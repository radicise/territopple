/**
 * @file
 * primary achievement logic
 */
const fs = require("fs");
const path = require("path");
const { clone, ensureFile, __dname, delay, settings } = require("../../../defs.js");
const { acts_data, mdb, achi_data, client, collection, db } = require("../db.js");
const { AccountRecord, FlagF1, checkFlag } = require("../types.js");
const { AchiHookMod, ANotification } = require("./types.js");
const { sendEmail, mailtransport } = require("../mail.js");


const MANIFEST_PATH = path.join(__dname, "persist", "achi-modules.json");
ensureFile(MANIFEST_PATH);

/**@type {Record<string,{enabled:boolean,missing:boolean}} */
const MANIFEST = JSON.parse(fs.readFileSync(MANIFEST_PATH, {encoding:"utf-8"})||"{}");

/**@type {AchiHookMod[]} */
const HOOKS = [];

/**@type {Record<string,[string,AchiHookMod]>} */
const MOD_RECORD = {};

for (const key in MANIFEST) {
    MANIFEST[key].missing = true;
}

fs.readdirSync(path.join(__dirname, "mods")).forEach(v => {
    if (v.endsWith(".js")) {
        /**@type {AchiHookMod} */
        const MOD = require(path.join(__dirname, "mods", v)).mod;
        let manent = MANIFEST[MOD.modId];
        MOD_RECORD[MOD.modId] = [v,MOD];
        if (!manent) {
            manent = {enabled:false,missing:false};
            MANIFEST[MOD.modId] = manent;
        }
        manent.missing = false;
        if (manent.enabled) {
            console.log(`LOADING ACHI MODULE "${MOD.modId}"`);
            HOOKS.push(MOD);
        }
    }
});

for (const key in MANIFEST) {
    const manent = MANIFEST[key];
    if (!manent.enabled) console.log(`SKIPPING ACHI MODULE "${key}" (DISABLED)`);
    else if (manent.missing) console.log(`SKIPPING ACHI MODULE "${key}" (MISSING)`);
}

fs.writeFileSync(MANIFEST_PATH, JSON.stringify(MANIFEST), {encoding:"utf-8"});

/**
 * @param {AccountRecord} acc
 * @returns {boolean}
 */
function eligibleForEmail(acc) {
    if (settings.DEVENV) {
        return acc.devtst;
    }
    return checkFlag(acc.flagf1, FlagF1.EMAIL_ACHIEVEMENTS);
}

/**
 * returns null on success, returns [HTTPStatus, Message] on failure
 * @param {string} modid
 * @returns {Promise<[number,string]?>}
 */
async function enableModule(modid) {
    if (!(modid in MANIFEST) || MANIFEST[modid].missing) return [404, "module not found"];
    if (MANIFEST[modid].enabled) return [400, "module already enabled"];

    const H = [MOD_RECORD[modid][1]];
    
    try {
        await scanAccountsInternal("init", {}, H, 10, 200);
    } catch (E) {
        return [500, `mongo error: ${E}`];
    }
    MANIFEST[modid].enabled = true;
    fs.writeFileSync(MANIFEST_PATH, JSON.stringify(MANIFEST), {encoding:"utf-8"});
    HOOKS.push(MOD_RECORD[modid][1]);
    return null;
}

/**
 * @param {ANotification} notif
 * @param {string} addr
 * @param {string} name
 * @returns {import("nodemailer").SendMailOptions}
 */
function notifToEmailOpts(notif, addr, name) {
    const displayName = MOD_RECORD[notif.mid][1].achis[notif.aid].displayName;
    let subject = "Uh Oh, this achievment notification got an invalid type!";
    switch (notif.type) {
        case "level": {
            subject = `${name}, your ${displayName} achievement has leveled up!`;
            break;
        }
        case "grant": {
            subject = `${name}, you just got the ${displayName} achievement!`;
            break;
        }
    }
    const msg = notif.message??"Congratulations on your achievement!";
    const text = `${msg}\n\nVisit https://territopple.net/account/achievements to see it.`;
    const html = `<p>${msg}<br>Visit <a href="https://territopple.net/account/achievements" target="_blank">https://territopple.net/account/achievements</a> to see it.</p>`;
    return {to:addr,from:`"Automation" <automation@territopple.net>`,subject,text,html};
}

/**
 * @param {string} hook
 * @param {object?} data
 * @param {AchiHookMod[]} handlers
 * @param {number} batchsize
 * @param {number} delayms
 */
async function scanAccountsInternal(hook, data, handlers, batchsize, delayms) {
    let sched_updates = [];
    /**@type {import("nodemailer").SendMailOptions[]} */
    let sched_emails = [];
    let i = 0;

    const cur = collection.aggregate([{"$match":{"cdate":{"$lte":Date.now()}}},{"$lookup":{from:"achis",localField:"_id",foreignField:"_id",as:"achis"}}]).batchSize(batchsize);
    for await(const item of cur) {
        const to = delay(delayms);
        i ++;
        const [update, notifs] = await executeHooksInternal(item,hook,data??{},item.achis[0],handlers);
        if (eligibleForEmail(item)) {
            sched_emails.push(...notifs.map(v => notifToEmailOpts(v, item.email, item.name)));
        }
        sched_updates.push({"updateOne":{"filter":{_id:item._id},"upsert":true,"update":update}});
        if (i >= batchsize) {
            await Promise.allSettled([achi_data.bulkWrite(sched_updates), ...sched_emails.map(v => mailtransport.sendMail(v))]);
            sched_updates = [];
            sched_emails = [];
            i = 0;
        }
        await to;
    }
    if (i) {
        await Promise.allSettled([achi_data.bulkWrite(sched_updates), ...sched_emails.map(v => mailtransport.sendMail(v))]);
    }
}

/**
 * @param {string} hook
 * @param {object?} data
 */
async function scanAccounts(hook, data) {
    await scanAccountsInternal(hook, data, HOOKS, 10, 200);
}

/**
 * runs the handlers and returns an object that can be passed to mongodb's update API and
 * an array of notifications to send
 * @param {AccountRecord} acc
 * @param {string} hook
 * @param {object} data
 * @param {Record<string, object>} cinfo
 * @param {AchiHookMod[]} handlers
 * @returns {Promise<[object,ANotification[]]>}
 */
async function executeHooksInternal(acc, hook, data, cinfo, handlers) {
    const updates = {"$set":{id:acc.id},"$inc":{}};
    /**@type {ANotification[]} */
    const notifs = [];
    handlers.forEach(v => {
        v.handler(hook, acc, data, (cinfo??{})[v.modId]).forEach(u => {
            if (u.notify) {
                notifs.push({...u.notify,mid:v.modId,aid:u.id});
            }
            for (const [key, val] of Object.entries(u.fields)) {
                const FID = `${v.modId}.${u.id}.${key}`;
                switch (val.op) {
                    case "set": {
                        updates["$set"][FID] = val.value;
                        break;
                    }
                    case "+": {
                        updates["$inc"][FID] = val.value;
                        break;
                    }
                }
            }
        });
    });
    return [updates, notifs];
}


/**
 * @param {AccountRecord} acc
 * @param {string} hook
 * @param {object} data
 * @param {object} [cinfo]
 */
async function executeHook(acc, hook, data, cinfo) {
    if (!cinfo) {
        cinfo = await achi_data.findOne({_id:acc._id});
    }
    const [updates, notifs] = await executeHooksInternal(acc, hook, data, cinfo, HOOKS);
    await achi_data.updateOne({_id:acc._id}, updates, {"upsert":true});
    if (eligibleForEmail(acc)) {
        for (const notif of notifs) {
            await mailtransport.sendMail(notifToEmailOpts(notif, acc.email, acc.name));
        }
    }
}

/**
 * @param {AccountRecord} acc
 * @param {object} [achi]
 * @returns {Promise<{img:string?,title:string,description:string}[]>}
 */
async function getAchievementData(acc, achi) {
    if (achi === undefined) {
        achi = await achi_data.findOne({_id:acc._id});
    }
    if (!achi) return [];
    return HOOKS.flatMap(mod => !(mod.modId in achi)?[]:Object.entries(mod.achis).map(([k,v])=>!(k in achi[mod.modId])?null:v.display(acc, achi[mod.modId][k])).filter(v => v!==null));
}

/**
 * returns the module manifest
 * @returns {{id:string,missing:boolean,enabled:boolean}[]}
 */
function getModules() {
    return Object.entries(MANIFEST).map(v => ({id:v[0],...v[1]}));
}

exports.executeHook = executeHook;
exports.scanAccounts = scanAccounts;
exports.enableModule = enableModule;
exports.getModules = getModules;
exports.getAchievementData = getAchievementData;


let achiDebugCommand = async function(l) {
    console.log(await Promise.resolve(eval(l)));
};

if (process.argv.includes("--no-in")) {
    achiDebugCommand = async () => {};
}

exports.achiDebugCommand = achiDebugCommand;
