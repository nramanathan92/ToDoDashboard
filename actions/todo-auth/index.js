/*
 * User registration and login action.
 * Stores users and sessions in Adobe I/O State (KV store).
 * Passwords are hashed with PBKDF2 + random salt.
 * On login, a 24-hour session token is issued.
 */

const { Core } = require('@adobe/aio-sdk')
const { errorResponse, stringParameters } = require('../utils')
const crypto = require('crypto')

async function main (params) {
  const logger = Core.Logger('todo-auth', { level: params.LOG_LEVEL || 'info' })

  try {
    logger.debug(stringParameters(params))
    const { action } = params

    if (action === 'register') return register(params, logger)
    if (action === 'login') return login(params, logger)
    if (action === 'validate') return validate(params, logger)

    return errorResponse(400, `unknown action: ${action}`, logger)
  } catch (e) {
    logger.error(e)
    return errorResponse(500, `server error: ${e.message}`, logger)
  }
}

async function register (params, logger) {
  const { username, password } = params
  if (!username || !password) return errorResponse(400, 'missing username or password', logger)
  if (username.length < 3) return errorResponse(400, 'username must be at least 3 characters', logger)
  if (password.length < 6) return errorResponse(400, 'password must be at least 6 characters', logger)

  const stateLib = require('@adobe/aio-lib-state')
  const state = await stateLib.init()

  const existing = await state.get(`user_${username}`)
  if (existing) return errorResponse(409, 'username already taken', logger)

  const salt = crypto.randomBytes(16).toString('hex')
  const passwordHash = await hashPassword(password, salt)

  await state.put(`user_${username}`, JSON.stringify({
    username,
    passwordHash,
    salt,
    createdAt: new Date().toISOString()
  }), { ttl: 31536000 })

  logger.info(`registered user: ${username}`)
  return { statusCode: 200, body: { message: 'user created successfully', username } }
}

async function login (params, logger) {
  const { username, password } = params
  if (!username || !password) return errorResponse(400, 'missing username or password', logger)

  const stateLib = require('@adobe/aio-lib-state')
  const state = await stateLib.init()

  const userEntry = await state.get(`user_${username}`)
  if (!userEntry) return errorResponse(401, 'invalid credentials', logger)

  const user = JSON.parse(userEntry.value)
  const hash = await hashPassword(password, user.salt)

  if (hash !== user.passwordHash) return errorResponse(401, 'invalid credentials', logger)

  const token = crypto.randomBytes(32).toString('hex')
  const expiresAt = Date.now() + 24 * 60 * 60 * 1000

  await state.put(`session_${token}`, JSON.stringify({ username, expiresAt }), { ttl: 86400 })

  logger.info(`login: ${username}`)
  return { statusCode: 200, body: { token, username } }
}

async function validate (params, logger) {
  const { sessionToken } = params
  if (!sessionToken) return errorResponse(400, 'missing sessionToken', logger)

  const stateLib = require('@adobe/aio-lib-state')
  const state = await stateLib.init()

  const sessionEntry = await state.get(`session_${sessionToken}`)
  if (!sessionEntry) return errorResponse(401, 'invalid or expired session', logger)

  const session = JSON.parse(sessionEntry.value)
  if (Date.now() > session.expiresAt) {
    await state.delete(`session_${sessionToken}`)
    return errorResponse(401, 'session expired', logger)
  }

  return { statusCode: 200, body: { username: session.username, valid: true } }
}

function hashPassword (password, salt) {
  return new Promise((resolve, reject) => {
    crypto.pbkdf2(password, salt, 100000, 64, 'sha512', (err, key) => {
      if (err) reject(err)
      else resolve(key.toString('hex'))
    })
  })
}

exports.main = main
