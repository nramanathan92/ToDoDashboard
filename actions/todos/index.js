/*
 * Todo CRUD action.
 * All operations require a valid sessionToken (issued by todo-auth).
 * Todos are stored per-user in Adobe I/O State as a JSON array.
 */

const { Core } = require('@adobe/aio-sdk')
const { errorResponse, stringParameters } = require('../utils')
const { v4: uuidv4 } = require('uuid')

async function main (params) {
  const logger = Core.Logger('todos', { level: params.LOG_LEVEL || 'info' })

  try {
    logger.debug(stringParameters(params))

    const username = await authenticate(params, logger)
    if (!username) return errorResponse(401, 'unauthorized', logger)

    const { action } = params

    if (action === 'list') return listTodos(username, logger)
    if (action === 'create') return createTodo(username, params, logger)
    if (action === 'update') return updateTodo(username, params, logger)
    if (action === 'delete') return deleteTodo(username, params, logger)

    return errorResponse(400, `unknown action: ${action}`, logger)
  } catch (e) {
    logger.error(e)
    return errorResponse(500, `server error: ${e.message}`, logger)
  }
}

async function authenticate (params, logger) {
  const { sessionToken } = params
  if (!sessionToken) return null

  const stateLib = require('@adobe/aio-lib-state')
  const state = await stateLib.init()

  const sessionEntry = await state.get(`session_${sessionToken}`)
  if (!sessionEntry) return null

  const session = JSON.parse(sessionEntry.value)
  if (Date.now() > session.expiresAt) {
    await state.delete(`session_${sessionToken}`)
    return null
  }
  return session.username
}

async function getTodosForUser (state, username) {
  const entry = await state.get(`todos_${username}`)
  if (!entry) return []
  return JSON.parse(entry.value)
}

async function saveTodosForUser (state, username, todos) {
  await state.put(`todos_${username}`, JSON.stringify(todos), { ttl: 31536000 })
}

async function listTodos (username, logger) {
  const stateLib = require('@adobe/aio-lib-state')
  const state = await stateLib.init()
  const todos = await getTodosForUser(state, username)
  logger.info(`list todos for ${username}: ${todos.length} items`)
  return { statusCode: 200, body: { todos } }
}

async function createTodo (username, params, logger) {
  const { title, description = '', status = 'pending', priority = 'medium' } = params
  if (!title) return errorResponse(400, 'missing title', logger)

  const stateLib = require('@adobe/aio-lib-state')
  const state = await stateLib.init()
  const todos = await getTodosForUser(state, username)

  const now = new Date().toISOString()
  const todo = { id: uuidv4(), title, description, status, priority, createdAt: now, updatedAt: now }
  todos.push(todo)

  await saveTodosForUser(state, username, todos)
  logger.info(`created todo ${todo.id} for ${username}`)
  return { statusCode: 200, body: { todo } }
}

async function updateTodo (username, params, logger) {
  const { id, title, description, status, priority } = params
  if (!id) return errorResponse(400, 'missing todo id', logger)

  const stateLib = require('@adobe/aio-lib-state')
  const state = await stateLib.init()
  const todos = await getTodosForUser(state, username)

  const idx = todos.findIndex(t => t.id === id)
  if (idx === -1) return errorResponse(404, 'todo not found', logger)

  const updated = {
    ...todos[idx],
    ...(title !== undefined && { title }),
    ...(description !== undefined && { description }),
    ...(status !== undefined && { status }),
    ...(priority !== undefined && { priority }),
    updatedAt: new Date().toISOString()
  }
  todos[idx] = updated

  await saveTodosForUser(state, username, todos)
  logger.info(`updated todo ${id} for ${username}`)
  return { statusCode: 200, body: { todo: updated } }
}

async function deleteTodo (username, params, logger) {
  const { id } = params
  if (!id) return errorResponse(400, 'missing todo id', logger)

  const stateLib = require('@adobe/aio-lib-state')
  const state = await stateLib.init()
  const todos = await getTodosForUser(state, username)

  const filtered = todos.filter(t => t.id !== id)
  if (filtered.length === todos.length) return errorResponse(404, 'todo not found', logger)

  await saveTodosForUser(state, username, filtered)
  logger.info(`deleted todo ${id} for ${username}`)
  return { statusCode: 200, body: { message: 'todo deleted' } }
}

exports.main = main
