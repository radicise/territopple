const { AchiHookMod, AchiStateMod, AchiModDef, AchiModFunc } = require("../types.js");
const mdb = require("mongodb");

/**@type {AchiModFunc<{module:string,achievement:string}, {anniversary:{age:number}}>} */
const handler = (hook, acc, data, cinfo) => {
    /**@type {AchiStateMod[]} */
    const updates = [];
    // ensures that this isn't accidentally run for all accounts during testing
    if (hook === "init") {// || hook === "scan.periodic") {
        const cdate = new Date(acc.cdate);
        const ndate = new Date();
        const cmon = cdate.getUTCMonth(), nmon = ndate.getUTCMonth();
        const cday = cdate.getUTCDate(), nday = ndate.getUTCDate();
        const cyear = cdate.getUTCFullYear(), nyear = ndate.getUTCFullYear();
        let age = nyear - cyear;
        if (cmon > nmon) {
            age -= 1;
        } else if (cmon === nmon) {
            if (cday > nday) {
                age -= 1;
            }
        }
        if (age < 0) age = 0;
        if (cinfo?.anniversary.age !== age && age > 0) {
            updates.push({id:"anniversary",fields:{age:{op:"set",value:new mdb.Int32(age)}},notify:{type:cinfo?.anniversary.age?"level":"grant",message:age===1?"Wow, a whole year! Thanks for sticking with us!":`Wow, ${age} years! Thanks for sticking with us, keep toppling!`}});
        }
    } else if (hook === "manual.special") {
        if (data.module === "anniversary" && data.achievement === "true-toppler") {
            updates.push({id:"true-toppler",fields:{granted:{op:"set",value:true}}});
        }
    }
    return updates;
};

/**@type {AchiModDef} */
const achis = {
    "anniversary": {description:"Tracks the age of an account.",fields:{"age":"The account age."},displayName:"Anniversary",display:(acc,cinfo)=>{
        if (cinfo.age === 0) return null;
        return {
            img: null,
            title: `${cinfo.age} Year Anniversary`,
            description: `You've been with us for ${cinfo.age} year${cinfo.age>1?'s':''}. Thanks so much for being part of our journey!`
        };
    }},
    "true-toppler": {description:"A badge granted to those who were there from the begining.",fields:{"granted":"If this account has the achievement."},displayName:"True Toppler",display:(acc,cinfo)=>{
        if (!cinfo.granted) return null;
        return {
            img: "/assets/icons/AchiTrueToppler.svg",
            title: "True Toppler",
            description: "You've been here since the very begining, it means the world to us."
        }
    }}
};

/**@type {AchiHookMod} */
const mod = {
    modId: "anniversary",
    description: "This module provides anniversary achievements.",
    achis,
    handler
};

exports.mod = mod;
