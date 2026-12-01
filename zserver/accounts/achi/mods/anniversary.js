const { AchiHookMod, AchiStateMod, AchiModDef, AchiModFunc } = require("../types.js");
const mdb = require("mongodb");

/**@type {AchiModFunc<any, {anniversary:{age:number}}>} */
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
