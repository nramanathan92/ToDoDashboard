/*
 * Todo dashboard page with user auth, create/edit/view/delete todos.
 * Actions todo-auth and todos must be deployed (aio app deploy).
 */

import React, { useState, useEffect, useCallback } from 'react'
import PropTypes from 'prop-types'
import {
  View,
  Flex,
  Heading,
  Text,
  Button,
  ActionButton,
  TextField,
  TextArea,
  Form,
  Picker,
  Item,
  ProgressCircle,
  StatusLight,
  DialogTrigger,
  Dialog,
  Divider,
  Content,
  ButtonGroup,
  AlertDialog
} from '@adobe/react-spectrum'
import Add from '@spectrum-icons/workflow/Add'
import Edit from '@spectrum-icons/workflow/Edit'
import Delete from '@spectrum-icons/workflow/Delete'
import User from '@spectrum-icons/workflow/User'
import CheckmarkCircle from '@spectrum-icons/workflow/CheckmarkCircle'

import allActions from '../config.json'
import actionWebInvoke from '../utils'

const TODO_AUTH_ACTION = allActions['ToDoDashboard/todo-auth']
const TODOS_ACTION = allActions['ToDoDashboard/todos']

const STATUS_OPTIONS = [
  { key: 'pending', label: 'Pending' },
  { key: 'in-progress', label: 'In Progress' },
  { key: 'completed', label: 'Completed' }
]
const PRIORITY_OPTIONS = [
  { key: 'low', label: 'Low' },
  { key: 'medium', label: 'Medium' },
  { key: 'high', label: 'High' }
]

const STATUS_VARIANT = { pending: 'notice', 'in-progress': 'info', completed: 'positive' }
const PRIORITY_COLOR = { low: '#2da44e', medium: '#bf8700', high: '#d1373b' }

function extractError (err) {
  const msg = err.message || String(err)
  const match = msg.match(/message: (.+)$/)
  return match ? match[1] : msg
}

// ── TodoApp ───────────────────────────────────────────────────────────────────

function TodoApp () {
  const [session, setSession] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem('todo_session') || 'null') } catch { return null }
  })
  const [todos, setTodos] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [authView, setAuthView] = useState('login')

  const [authUsername, setAuthUsername] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authConfirm, setAuthConfirm] = useState('')
  const [authLoading, setAuthLoading] = useState(false)
  const [authError, setAuthError] = useState('')
  const [authSuccess, setAuthSuccess] = useState('')

  const callAuthAction = useCallback(async (params) => {
    if (!TODO_AUTH_ACTION) throw new Error('todo-auth action not deployed yet. Run: aio app deploy')
    return actionWebInvoke(TODO_AUTH_ACTION, {}, params)
  }, [])

  const callTodosAction = useCallback(async (params) => {
    if (!TODOS_ACTION) throw new Error('todos action not deployed yet. Run: aio app deploy')
    if (!session) throw new Error('not authenticated')
    return actionWebInvoke(TODOS_ACTION, {}, { ...params, sessionToken: session.token })
  }, [session])

  const loadTodos = useCallback(async () => {
    if (!session) return
    setLoading(true)
    setError('')
    try {
      const res = await callTodosAction({ action: 'list' })
      setTodos(res.todos || [])
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [session, callTodosAction])

  useEffect(() => {
    if (session) loadTodos()
  }, [session, loadTodos])

  function saveSession (token, username) {
    const s = { token, username }
    sessionStorage.setItem('todo_session', JSON.stringify(s))
    setSession(s)
  }

  function logout () {
    sessionStorage.removeItem('todo_session')
    setSession(null)
    setTodos([])
    setAuthUsername('')
    setAuthPassword('')
    setAuthError('')
    setAuthSuccess('')
  }

  async function handleLogin (e) {
    e.preventDefault && e.preventDefault()
    setAuthError('')
    setAuthLoading(true)
    try {
      const res = await callAuthAction({ action: 'login', username: authUsername, password: authPassword })
      saveSession(res.token, res.username)
    } catch (err) {
      setAuthError(extractError(err))
    } finally {
      setAuthLoading(false)
    }
  }

  async function handleRegister (e) {
    e.preventDefault && e.preventDefault()
    setAuthError('')
    if (authPassword !== authConfirm) { setAuthError('passwords do not match'); return }
    setAuthLoading(true)
    try {
      await callAuthAction({ action: 'register', username: authUsername, password: authPassword })
      setAuthSuccess('Account created! You can now log in.')
      setAuthView('login')
      setAuthPassword('')
      setAuthConfirm('')
    } catch (err) {
      setAuthError(extractError(err))
    } finally {
      setAuthLoading(false)
    }
  }

  // Callbacks passed to dialogs — only update parent todos list, no loading/error state here
  function onTodoCreated (todo) { setTodos(prev => [...prev, todo]) }
  function onTodoUpdated (todo) { setTodos(prev => prev.map(t => t.id === todo.id ? todo : t)) }
  function onTodoDeleted (id) { setTodos(prev => prev.filter(t => t.id !== id)) }

  // Drag-and-drop state
  const [dragTodoId, setDragTodoId] = useState(null)
  const [dragOverStatus, setDragOverStatus] = useState(null)

  async function handleDrop (targetStatus) {
    setDragOverStatus(null)
    if (!dragTodoId) return
    const todo = todos.find(t => t.id === dragTodoId)
    if (!todo || todo.status === targetStatus) { setDragTodoId(null); return }
    // Optimistic update
    setTodos(prev => prev.map(t => t.id === dragTodoId ? { ...t, status: targetStatus } : t))
    setDragTodoId(null)
    try {
      const res = await callTodosAction({ action: 'update', id: dragTodoId, status: targetStatus })
      setTodos(prev => prev.map(t => t.id === res.todo.id ? res.todo : t))
    } catch (e) {
      setError(extractError(e))
      // revert on failure
      setTodos(prev => prev.map(t => t.id === dragTodoId ? todo : t))
    }
  }

  // ── Auth screen ─────────────────────────────────────────────────────────────

  if (!session) {
    return (
      <View maxWidth='size-4600' margin='auto' marginTop='size-400'>
        <Flex direction='column' alignItems='center' gap='size-200'>
          <Heading level={1}>Todo Dashboard</Heading>
          <Text>Manage your tasks. Log in or create an account.</Text>
        </Flex>

        <View
          backgroundColor='gray-50'
          borderRadius='medium'
          borderWidth='thin'
          borderColor='gray-300'
          padding='size-400'
          marginTop='size-300'
        >
          <Flex direction='row' justifyContent='center' gap='size-200' marginBottom='size-300'>
            <Button
              variant={authView === 'login' ? 'cta' : 'secondary'}
              onPress={() => { setAuthView('login'); setAuthError(''); setAuthSuccess('') }}
            >Log In</Button>
            <Button
              variant={authView === 'register' ? 'cta' : 'secondary'}
              onPress={() => { setAuthView('register'); setAuthError(''); setAuthSuccess('') }}
            >Register</Button>
          </Flex>

          {authSuccess && <View marginBottom='size-200'><StatusLight variant='positive'>{authSuccess}</StatusLight></View>}
          {authError && <View marginBottom='size-200'><StatusLight variant='negative'>{authError}</StatusLight></View>}

          {authView === 'login' ? (
            <Form onSubmit={handleLogin}>
              <TextField label='Username' value={authUsername} onChange={setAuthUsername} isRequired width='100%' />
              <TextField label='Password' type='password' value={authPassword} onChange={setAuthPassword} isRequired width='100%' />
              <Flex marginTop='size-200' justifyContent='flex-end' alignItems='center' gap='size-200'>
                {authLoading && <ProgressCircle aria-label='loading' isIndeterminate size='S' />}
                <Button variant='cta' type='submit' isDisabled={authLoading || !authUsername || !authPassword}>Log In</Button>
              </Flex>
            </Form>
          ) : (
            <Form onSubmit={handleRegister}>
              <TextField label='Username' value={authUsername} onChange={setAuthUsername} isRequired description='At least 3 characters' width='100%' />
              <TextField label='Password' type='password' value={authPassword} onChange={setAuthPassword} isRequired description='At least 6 characters' width='100%' />
              <TextField label='Confirm Password' type='password' value={authConfirm} onChange={setAuthConfirm} isRequired width='100%' />
              <Flex marginTop='size-200' justifyContent='flex-end' alignItems='center' gap='size-200'>
                {authLoading && <ProgressCircle aria-label='loading' isIndeterminate size='S' />}
                <Button variant='cta' type='submit' isDisabled={authLoading || !authUsername || !authPassword || !authConfirm}>Create Account</Button>
              </Flex>
            </Form>
          )}
        </View>

        {(!TODO_AUTH_ACTION || !TODOS_ACTION) && (
          <View marginTop='size-300'>
            <StatusLight variant='notice'>
              Actions not yet deployed. Run <strong>aio app deploy</strong> to activate the backend.
            </StatusLight>
          </View>
        )}
      </View>
    )
  }

  // ── Dashboard ────────────────────────────────────────────────────────────────

  const byStatus = (status) => todos.filter(t => t.status === status)

  return (
    <View>
      <Flex alignItems='center' justifyContent='space-between' marginBottom='size-300'>
        <Heading level={1} margin='size-0'>Todo Dashboard</Heading>
        <Flex alignItems='center' gap='size-200'>
          <Flex alignItems='center' gap='size-100'>
            <User aria-label='user' size='S' />
            <Text><strong>{session.username}</strong></Text>
          </Flex>
          <Button variant='secondary' onPress={logout}>Log Out</Button>
        </Flex>
      </Flex>

      {error && <View marginBottom='size-200'><StatusLight variant='negative'>{error}</StatusLight></View>}

      <Flex alignItems='center' justifyContent='space-between' marginBottom='size-300'>
        <Text>{todos.length} task{todos.length !== 1 ? 's' : ''} total</Text>
        <Flex gap='size-100' alignItems='center'>
          {loading && <ProgressCircle aria-label='loading' isIndeterminate size='S' />}
          <DialogTrigger type='modal'>
            <ActionButton><Add aria-label='add' /><Text>New Todo</Text></ActionButton>
            {(close) => (
              <TodoFormDialog
                title='Create Todo'
                initialValues={{ title: '', description: '', status: 'pending', priority: 'medium' }}
                callTodosAction={callTodosAction}
                onSuccess={onTodoCreated}
                close={close}
              />
            )}
          </DialogTrigger>
        </Flex>
      </Flex>

      {todos.length === 0 && !loading && (
        <View backgroundColor='gray-50' borderRadius='medium' borderWidth='thin' borderColor='gray-300' padding='size-600'>
          <Flex direction='column' alignItems='center' gap='size-200'>
            <CheckmarkCircle aria-label='empty' size='L' />
            <Heading level={3}>No todos yet</Heading>
            <Text>Click "New Todo" to get started.</Text>
          </Flex>
        </View>
      )}

      {todos.length > 0 && (
        <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
          {STATUS_OPTIONS.map(({ key, label }) => (
            <div
              key={key}
              style={{
                flex: 1,
                minWidth: '280px',
                backgroundColor: dragOverStatus === key ? '#e8f0fe' : '#f5f5f5',
                borderRadius: '8px',
                border: `2px solid ${dragOverStatus === key ? '#4285f4' : '#e0e0e0'}`,
                padding: '16px',
                transition: 'background 0.15s, border-color 0.15s'
              }}
              onDragOver={(e) => { e.preventDefault(); setDragOverStatus(key) }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDragOverStatus(null) }}
              onDrop={(e) => { e.preventDefault(); handleDrop(key) }}
            >
              <Flex alignItems='center' gap='size-100' marginBottom='size-200'>
                <StatusLight variant={STATUS_VARIANT[key]} margin='size-0'>{label}</StatusLight>
                <Text>({byStatus(key).length})</Text>
              </Flex>
              <Divider size='S' marginBottom='size-200' />
              <Flex direction='column' gap='size-150'>
                {byStatus(key).map(todo => (
                  <TodoCard
                    key={todo.id}
                    todo={todo}
                    callTodosAction={callTodosAction}
                    onUpdated={onTodoUpdated}
                    onDeleted={onTodoDeleted}
                    onDragStart={() => setDragTodoId(todo.id)}
                    onDragEnd={() => setDragTodoId(null)}
                  />
                ))}
                {byStatus(key).length === 0 && (
                  <Text UNSAFE_style={{ color: '#999', fontStyle: 'italic', fontSize: '13px' }}>
                    {dragOverStatus === key ? '⬇ Drop here' : `No ${label.toLowerCase()} tasks`}
                  </Text>
                )}
              </Flex>
            </div>
          ))}
        </div>
      )}
    </View>
  )
}

// ── TodoCard ──────────────────────────────────────────────────────────────────

function TodoCard ({ todo, callTodosAction, onUpdated, onDeleted, onDragStart, onDragEnd }) {
  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      style={{ cursor: 'grab', borderRadius: '6px', background: '#fff', border: '1px solid #e0e0e0', padding: '12px' }}
    >
      <Flex direction='column' gap='size-75'>
        <Flex alignItems='flex-start' justifyContent='space-between'>
          <Text UNSAFE_style={{ fontWeight: 600, fontSize: '14px', flex: 1 }}>{todo.title}</Text>
          <View UNSAFE_style={{
            fontSize: '11px', fontWeight: 700, color: '#fff',
            backgroundColor: PRIORITY_COLOR[todo.priority],
            borderRadius: '10px', padding: '1px 8px', marginLeft: '8px', whiteSpace: 'nowrap'
          }}>
            {todo.priority}
          </View>
        </Flex>

        {todo.description && (
          <Text UNSAFE_style={{ fontSize: '12px', color: '#555' }}>{todo.description}</Text>
        )}

        <Text UNSAFE_style={{ fontSize: '11px', color: '#888' }}>
          {new Date(todo.createdAt).toLocaleDateString()}
        </Text>

        <Flex gap='size-100' marginTop='size-50'>
          <DialogTrigger type='modal'>
            <ActionButton isQuiet aria-label='edit' UNSAFE_style={{ minWidth: 0 }}>
              <Edit size='S' aria-label='edit' />
            </ActionButton>
            {(close) => (
              <TodoFormDialog
                title='Edit Todo'
                initialValues={{ title: todo.title, description: todo.description, status: todo.status, priority: todo.priority }}
                editId={todo.id}
                callTodosAction={callTodosAction}
                onSuccess={onUpdated}
                close={close}
              />
            )}
          </DialogTrigger>

          <DialogTrigger type='modal'>
            <ActionButton isQuiet aria-label='delete' UNSAFE_style={{ minWidth: 0 }}>
              <Delete size='S' aria-label='delete' />
            </ActionButton>
            {(close) => (
              <AlertDialog
                title='Delete Todo'
                variant='destructive'
                primaryActionLabel='Delete'
                cancelLabel='Cancel'
                onPrimaryAction={async () => {
                  await callTodosAction({ action: 'delete', id: todo.id })
                  onDeleted(todo.id)
                  close()
                }}
                onCancel={close}
              >
                Are you sure you want to delete &ldquo;{todo.title}&rdquo;? This cannot be undone.
              </AlertDialog>
            )}
          </DialogTrigger>
        </Flex>
      </Flex>
    </div>
  )
}

// ── TodoFormDialog ────────────────────────────────────────────────────────────
// Fully self-contained: owns form/loading/error state.
// Calls onSuccess → then close() — both while still mounted.

function TodoFormDialog ({ title, initialValues, editId, callTodosAction, onSuccess, close }) {
  const [form, setForm] = useState(initialValues)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSave () {
    if (!form.title.trim()) { setError('title is required'); return }
    setError('')
    setLoading(true)
    try {
      const params = editId
        ? { action: 'update', id: editId, ...form }
        : { action: 'create', ...form }
      const res = await callTodosAction(params)
      const todo = res.todo
      setLoading(false)   // update own state while still mounted
      onSuccess(todo)     // update parent todos list
      close()             // unmount last — nothing runs after this
    } catch (e) {
      setLoading(false)
      setError(extractError(e))
    }
  }

  return (
    <Dialog>
      <Heading>{title}</Heading>
      <Divider />
      <Content>
        {error && <View marginBottom='size-200'><StatusLight variant='negative'>{error}</StatusLight></View>}
        <Form>
          <TextField
            label='Title'
            value={form.title}
            onChange={(v) => setForm(f => ({ ...f, title: v }))}
            isRequired
            width='100%'
          />
          <TextArea
            label='Description'
            value={form.description}
            onChange={(v) => setForm(f => ({ ...f, description: v }))}
            width='100%'
          />
          <Picker
            label='Status'
            selectedKey={form.status}
            onSelectionChange={(v) => setForm(f => ({ ...f, status: v }))}
            width='100%'
          >
            {STATUS_OPTIONS.map(o => <Item key={o.key}>{o.label}</Item>)}
          </Picker>
          <Picker
            label='Priority'
            selectedKey={form.priority}
            onSelectionChange={(v) => setForm(f => ({ ...f, priority: v }))}
            width='100%'
          >
            {PRIORITY_OPTIONS.map(o => <Item key={o.key}>{o.label}</Item>)}
          </Picker>
        </Form>
      </Content>
      <ButtonGroup>
        <Button variant='secondary' onPress={close} isDisabled={loading}>Cancel</Button>
        <Flex alignItems='center' gap='size-100'>
          {loading && <ProgressCircle aria-label='saving' isIndeterminate size='S' />}
          <Button variant='cta' onPress={handleSave} isDisabled={loading}>Save</Button>
        </Flex>
      </ButtonGroup>
    </Dialog>
  )
}

TodoApp.propTypes = { ims: PropTypes.any }
TodoCard.propTypes = {
  todo: PropTypes.object,
  callTodosAction: PropTypes.func,
  onUpdated: PropTypes.func,
  onDeleted: PropTypes.func,
  onDragStart: PropTypes.func,
  onDragEnd: PropTypes.func
}
TodoFormDialog.propTypes = {
  title: PropTypes.string,
  initialValues: PropTypes.object,
  editId: PropTypes.string,
  callTodosAction: PropTypes.func,
  onSuccess: PropTypes.func,
  close: PropTypes.func
}

export default TodoApp
