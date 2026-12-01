const nodemailer = require("nodemailer");
const { settings } = require("../../defs.js");

const mailtransport = nodemailer.createTransport({
    host: settings.MAIL_CONFIG.HOST,
    port: settings.MAIL_CONFIG.PORT,
    secure: true,
    pool: true,
    maxConnections: 2,
    auth: {
        user: settings.MAIL_CONFIG.BOT_USER,
        pass: settings.MAIL_CONFIG.BOT_PASS
    },
    requireTLS: false,
    tls: {
        rejectUnauthorized: false
    },
    connectionTimeout: 2000
});

/**
 * @param {string} email
 * @param {string} subject
 * @param {string} code_href
 */
async function sendEmailVerification(email, subject, code_href) {
    await mailtransport.sendMail({
        from:`"Automation" <${settings.MAIL_CONFIG.BOT_USER}>`,
        to: email,
        subject: subject,
        text: code_href,
        html: `<a href="${code_href}" target="_blank">${code_href}</a>`
    });
}

/**
 * @param {string} recip
 * @param {string} subject
 * @param {string} text
 * @param {string?} html
 */
function sendEmail(recip, subject, text, html) {
    const opts = {
        from:`"Automation" <${settings.MAIL_CONFIG.BOT_USER}>`,
        to: recip,
        subject: subject,
        text: text
    };
    if (html) {
        opts.html = html;
    }
    return mailtransport.sendMail(opts);
}

exports.sendEmailVerification = sendEmailVerification;
exports.sendEmail = sendEmail;
exports.mailtransport = mailtransport;
