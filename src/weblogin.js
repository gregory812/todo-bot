// Opening the list in an ordinary browser: the bot and the app give a one-time link, the browser
// exchanges it for a session. Only hashes are stored, so a copy of the database opens nothing.
const crypto = require('crypto');
const { URL_APP } = require('./config');
const { storage } = require('./users');
const { hasApp } = require('./telegram');

const LINK_MS = 5 * 60 * 1000;
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const hashOf = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');
const issue = (user, link, life) => {
  const token = crypto.randomBytes(32).toString('base64url');
  storage.addLogin(hashOf(token), user, link, Date.now() + life);
  return token;
};

// the token is after "#", so it never gets into the logs of a server or a proxy
const loginLink = (user) => (hasApp ? `${URL_APP.split('#')[0]}#login=${issue(user, true, LINK_MS)}` : null);

// a link works once; null if it is used, expired or unknown
const openSession = (token) => {
  const user = storage.takeLink(hashOf(token), Date.now());
  return user ? issue(user, false, SESSION_MS) : null;
};
const sessionUser = (session) => storage.sessionUser(hashOf(session), Date.now());
const endSession = (session) => storage.dropLogin(hashOf(session));
const endAll = (user) => storage.dropLogins(user);

module.exports = { loginLink, openSession, sessionUser, endSession, endAll };
