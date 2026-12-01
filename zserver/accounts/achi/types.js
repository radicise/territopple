/**
 * @file
 * this file provides type definitions for achivement data
 */

const mdb = require("mongodb");

const { AccountRecord } = require("../types.js");

const HookClass = {
    /**
     * A periodically triggered hook
     * @readonly
     */
    PERIODIC: 0,
    /**
     * A hook triggered during matches
     * @readonly
     */
    MATCH: 1
};

Object.freeze(HookClass);

/**
 * @typedef ANotification
 * @type {{type:"grant"|"level",message?:string,mid:string,aid:string}}
 */
/**
 * @typedef AchiStateMod
 * @type {{id:string,fields:Record<string,{op:"set"|"+",value:any}>,notify?:{type:"grant"|"level",message?:string}}}
 */
/**
 * @typedef AchiModDisplayUnit
 * @type {string|{field:string}|{$switch:string,$default:string,values:Record<any,string>}}
 */
/**
 * @typedef AchiModDisplay
 * @type {{img:string?,title:string,description:string}}
 */
/**
 * @typedef AchiModDef
 * @type {Record<string,{fields:Record<string,string>,description:string,displayName:string,display:(acc:AccountRecord,cinfo:object)=>AchiModDisplay?}>}
 */
/**
 * `hook` is the achievement hook
 * `acc` is the account being processed
 * `data` is arbitrary data (eg. another account's id)
 * `cinfo` is the current achievement information stored in the DB
 * @template T
 * @template U
 * @typedef AchiModFunc
 * @type {(hook:string,acc:AccountRecord,data:T,cinfo:U?)=>AchiStateMod[]}
 */
/**
 * @typedef AchiHookMod
 * @type {{modId:string,description:string,achis:AchiModDef,handler:AchiModFunc<any,any>}}
 */
exports.ANotification = this.ANotification;
exports.AchiHookMod = this.AchiHookMod;
exports.AchiStateMod = this.AchiStateMod;
exports.AchiModFunc = this.AchiModFunc;
exports.AchiModDef = this.AchiModDef;
