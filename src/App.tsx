import { createSignal, For, Show } from 'solid-js'
import './App.css'

type Priority = 'high' | 'medium' | 'low'

type Task = {
  id: number
  text: string
  description: string
  priority: Priority
  deadline: string | null
  completed: boolean
  createdAt: string
  completedAt: string | null
}

type HistoryEntry = {
  hid: number
  taskId: number
  text: string
  description: string
  priority: Priority
  deadline: string | null
  createdAt: string
  completedAt: string | null
}

type Filter = 'all' | 'active' | 'completed' | 'history' | 'stats'

// ── Persistence helpers ──
function loadFromLocalStorage<T>(key: string, fallback: T): T {
  console.log(`%c loadFromLocalStorage("${key}") called — Reads saved data from localStorage (or returns fallback if nothing stored)`, 'color: #fb923c')
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch { return fallback }
}
function saveToLocalStorage(key: string, value: unknown) {
  console.log(`%c saveToLocalStorage("${key}") called — Persists data to localStorage so it survives page refresh`, 'color: #fb923c')
  localStorage.setItem(key, JSON.stringify(value))
}

// Restore saved state (migrate entries that pre-date the description field)
const loadedTasksFromStorage   = loadFromLocalStorage<Task[]>('tasks', []).map(t => ({ ...t, description: t.description ?? '' }))
const loadedHistoryFromStorage = loadFromLocalStorage<HistoryEntry[]>('history', []).map(e => ({ ...e, description: e.description ?? '' }))

let nextTaskId  = loadedTasksFromStorage.length   ? Math.max(...loadedTasksFromStorage.map(t => t.id))   + 1 : 1
let nextHistoryId = loadedHistoryFromStorage.length ? Math.max(...loadedHistoryFromStorage.map(e => e.hid)) + 1 : 1

const PRIORITY_ORDER: Record<Priority, number> = { high: 0, medium: 1, low: 2 }
const PRIORITY_LABEL: Record<Priority, string> = { high: 'High', medium: 'Medium', low: 'Low' }

function formatDateTimeShort(s: string) {
  console.log(`%c formatDateTimeShort() called — Converts an ISO datetime string into a short readable format like "Mar 12, 02:30 PM"`, 'color: #fbbf24')
  return new Date(s).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function formatDeadlineDate(s: string) {
  console.log(`%c formatDeadlineDate() called — Converts a YYYY-MM-DD date string into a readable format like "Mar 12, 2026"`, 'color: #fbbf24')
  return new Date(s + 'T00:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function checkIfOverdue(deadline: string | null, completed: boolean) {
  console.log(`%c checkIfOverdue() called — Checks if a task's deadline has passed and it's not yet completed`, 'color: #fbbf24')
  if (!deadline || completed) return false
  return new Date(deadline + 'T23:59:59') < new Date()
}

function App() {
  const [taskList, setTaskList] = createSignal<Task[]>(loadedTasksFromStorage)
  const [historyList, setHistoryList] = createSignal<HistoryEntry[]>(loadedHistoryFromStorage)
  const [selectedHistoryIds, setSelectedHistoryIds] = createSignal<Set<number>>(new Set())
  const [taskNameInput, setTaskNameInput] = createSignal('')
  const [taskPriorityInput, setTaskPriorityInput] = createSignal<Priority>('medium')
  const [taskDeadlineInput, setTaskDeadlineInput] = createSignal('')
  const [activeTab, setActiveTab] = createSignal<Filter>('all')
  const [sortOption, setSortOption] = createSignal<'none' | 'priority-asc' | 'priority-desc' | 'deadline'>('none')
  const [taskDescriptionInput, setTaskDescriptionInput] = createSignal('')
  type ConfirmState = { message: string; onConfirm: () => void }
  const [confirmPopupState, setConfirmPopupState] = createSignal<ConfirmState | null>(null)
  type EditDraft = { id: number; text: string; description: string; priority: Priority; deadline: string }
  const [editingTaskDraft, setEditingTaskDraft] = createSignal<EditDraft | null>(null)
  const showConfirmPopup = (message: string, onConfirm: () => void) => { console.log(`%c showConfirmPopup() called — Opens the confirmation popup with: "${message}"`, 'color: #f87171'); setConfirmPopupState({ message, onConfirm }) }

  const saveTasksToStorage = (t: Task[]) => { console.log(`%c saveTasksToStorage() called — Updates the tasks signal AND saves to localStorage in one step`, 'color: #fb923c'); setTaskList(t); saveToLocalStorage('tasks', t) }
  const saveHistoryToStorage = (h: HistoryEntry[]) => { console.log(`%c saveHistoryToStorage() called — Updates the history signal AND saves to localStorage in one step`, 'color: #fb923c'); setHistoryList(h); saveToLocalStorage('history', h) }

  const createNewTask = () => {
    console.log(`%c createNewTask() called — Creates a new task from the taskNameInput fields and also logs it to historyList`, 'color: #4ade80; font-weight: bold')
    const text = taskNameInput().trim()
    if (!text) return
    const now = new Date().toISOString()
    const id = nextTaskId++
    const priority = taskPriorityInput()
    const deadline = taskDeadlineInput() || null
    const description = taskDescriptionInput().trim()
    const newTask: Task = { id, text, description, priority, deadline, completed: false, createdAt: now, completedAt: null }
    const newEntry: HistoryEntry = { hid: nextHistoryId++, taskId: id, text, description, priority, deadline, createdAt: now, completedAt: null }
    saveTasksToStorage([...taskList(), newTask])
    saveHistoryToStorage([...historyList(), newEntry])
    setTaskNameInput('')
    setTaskPriorityInput('medium')
    setTaskDeadlineInput('')
    setTaskDescriptionInput('')
  }

  const removeTask = (id: number) => {
    console.log(`%c removeTask(${id}) called — Shows a confirm popup, then removes the task (historyList entry stays)`, 'color: #f87171; font-weight: bold')
    showConfirmPopup('Delete this task? This cannot be undone.', () => saveTasksToStorage(taskList().filter(t => t.id !== id)))
  }

  const toggleTaskCompletion = (id: number) => {
    console.log(`%c toggleTaskCompletion(${id}) called — Flips a task between completed/not-completed and syncs historyList`, 'color: #4ade80; font-weight: bold')
    const completedAt = taskList().find(t => t.id === id)?.completed ? null : new Date().toISOString()
    saveTasksToStorage(taskList().map(t => t.id === id ? { ...t, completed: !t.completed, completedAt } : t))
    saveHistoryToStorage(historyList().map(e => e.taskId === id ? { ...e, completedAt } : e))
  }

  const removeAllCompletedTasks = () => {
    console.log(`%c removeAllCompletedTasks() called — Shows a confirm popup, then removes all completed taskList at once`, 'color: #f87171; font-weight: bold')
    const n = getCompletedTasks().length
    showConfirmPopup(`Clear ${n} completed task${n === 1 ? '' : 's'}?`, () => saveTasksToStorage(taskList().filter(t => !t.completed)))
  }

  const removeHistoryEntry = (hid: number) => {
    console.log(`%c removeHistoryEntry(${hid}) called — Shows a confirm popup, then removes a single historyList entry`, 'color: #f87171; font-weight: bold')
    showConfirmPopup('Remove this historyList entry?', () => {
      saveHistoryToStorage(historyList().filter(e => e.hid !== hid))
      setSelectedHistoryIds(s => { const n = new Set(s); n.delete(hid); return n })
    })
  }

  const removeSelectedHistoryEntries = () => {
    console.log(`%c removeSelectedHistoryEntries() called — Shows a confirm popup, then bulk-deletes all selected historyList entries`, 'color: #f87171; font-weight: bold')
    const sel = new Set(selectedHistoryIds())
    const count = sel.size
    showConfirmPopup(`Delete ${count} selected ${count === 1 ? 'entry' : 'entries'}?`, () => {
      saveHistoryToStorage(historyList().filter(e => !sel.has(e.hid)))
      setSelectedHistoryIds(new Set<number>())
    })
  }

  const toggleHistoryCheckbox = (hid: number) => {
    console.log(`%c toggleHistoryCheckbox(${hid}) called — Adds or removes a historyList entry from the checkbox selection`, 'color: #fbbf24')
    setSelectedHistoryIds(s => { const n = new Set(s); n.has(hid) ? n.delete(hid) : n.add(hid); return n })
  }

  const checkIfAllHistorySelected = () => { console.log(`%c checkIfAllHistorySelected() called — Checks if every historyList entry is currently selected`, 'color: #fbbf24'); return historyList().length > 0 && selectedHistoryIds().size === historyList().length }
  const toggleSelectAllHistory = () => {
    console.log(`%c toggleSelectAllHistory() called — Selects all historyList entries, or deselects all if already fully selected`, 'color: #fbbf24')
    setSelectedHistoryIds(checkIfAllHistorySelected() ? new Set<number>() : new Set(historyList().map(e => e.hid)))
  }

  const filterTasksByTab = () => {
    console.log(`%c filterTasksByTab() called — Filters the task list based on the current tab (all / active / completed)`, 'color: #fbbf24')
    if (activeTab() === 'active') return taskList().filter(t => !t.completed)
    if (activeTab() === 'completed') return taskList().filter(t => t.completed)
    return taskList()
  }

  const sortFilteredTasks = () => {
    console.log(`%c sortFilteredTasks() called — Sorts the filtered taskList by the chosen sortOption option (priority or deadline)`, 'color: #fbbf24')
    const base = filterTasksByTab()
    const s = sortOption()
    if (s === 'priority-desc') return [...base].sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority])
    if (s === 'priority-asc') return [...base].sort((a, b) => PRIORITY_ORDER[b.priority] - PRIORITY_ORDER[a.priority])
    if (s === 'deadline') return [...base].sort((a, b) => {
      if (!a.deadline && !b.deadline) return 0
      if (!a.deadline) return 1
      if (!b.deadline) return -1
      return a.deadline.localeCompare(b.deadline)
    })
    return base
  }

  const openEditModal = (task: Task) => {
    console.log(`%c openEditModal(${task.id}) called — Opens the edit modal with this task's current values pre-filled`, 'color: #4ade80; font-weight: bold')
    setEditingTaskDraft({ id: task.id, text: task.text, description: task.description, priority: task.priority, deadline: task.deadline ?? '' })
  }

  const saveTaskEdits = () => {
    console.log(`%c saveTaskEdits() called — Saves the edited values back to the task and its matching historyList entry`, 'color: #4ade80; font-weight: bold')
    const d = editingTaskDraft()
    if (!d) return
    const text = d.text.trim()
    if (!text) return
    const deadline = d.deadline || null
    saveTasksToStorage(taskList().map(t => t.id === d.id ? { ...t, text, description: d.description.trim(), priority: d.priority, deadline } : t))
    saveHistoryToStorage(historyList().map(e => e.taskId === d.id ? { ...e, text, description: d.description.trim(), priority: d.priority, deadline } : e))
    setEditingTaskDraft(null)
  }

  const countActiveTasks = () => { console.log(`%c countActiveTasks() called — Counts how many tasks are not yet completed`, 'color: #fbbf24'); return taskList().filter(t => !t.completed).length }
  const getCompletedTasks = () => { console.log(`%c getCompletedTasks() called — Returns the list of all completed tasks`, 'color: #fbbf24'); return taskList().filter(t => t.completed) }
  const countOverdueTasks = () => { console.log(`%c countOverdueTasks() called — Counts tasks whose deadline has passed and aren't done yet`, 'color: #fbbf24'); return taskList().filter(t => checkIfOverdue(t.deadline, t.completed)).length }

  const getEmptyStateMessage = () => {
    console.log(`%c getEmptyStateMessage() called — Returns the appropriate icon, title, and subtitle when a tab has no taskList`, 'color: #fbbf24')
    if (activeTab() === 'completed') return { icon: '📋', title: 'No completed taskList', sub: 'Finish a task to see it here.' }
    if (activeTab() === 'active' && taskList().length > 0) return { icon: '🎉', title: 'All done!', sub: "You've completed everything." }
    return { icon: '✨', title: 'Add your first task', sub: 'What do you need to get done today?' }
  }

  return (
    <div class="app">
      <header class="app-header">
        <div class="header-brand">
          <div class="header-logo">✓</div>
          <h1 class="app-title">My Todo List</h1>
        </div>
        <p class="app-stats">
          <span>{taskList().length} total</span>
          <span class="stats-sep">·</span>
          <span>{countActiveTasks()} remaining</span>
          <Show when={getCompletedTasks().length > 0}>
            <span class="stats-sep">·</span>
            <span>{getCompletedTasks().length} done</span>
          </Show>
          <Show when={countOverdueTasks() > 0}>
            <span class="stats-sep">·</span>
            <span class="stats-overdue">{countOverdueTasks()} overdue</span>
          </Show>
        </p>
      </header>

      <main class="app-main">
        <div class="card">

          {/* Add task */}
          <div class="add-section">
            <div class="add-row-main">
              <input
                class="add-input"
                type="text"
                placeholder="What do you need to do?"
                value={taskNameInput()}
                onInput={e => setTaskNameInput(e.currentTarget.value)}
                onKeyDown={e => e.key === 'Enter' && createNewTask()}
                autocomplete="off"
              />
              <button class="btn-add" onClick={() => { console.log(`%c Button 'Add' pressed. Calling createNewTask()...`, 'color: #4ade80; font-weight: bold'); createNewTask() }}>
                <span class="btn-add-icon">+</span>
                Add
              </button>
            </div>
            <div class="add-row-meta">
              <select
                class="priority-select"
                value={taskPriorityInput()}
                onChange={e => setTaskPriorityInput(e.currentTarget.value as Priority)}
              >
                <option value="high">🔴 High Priority</option>
                <option value="medium">🟡 Medium Priority</option>
                <option value="low">🟢 Low Priority</option>
              </select>
              <div class="deadline-wrap">
                <label class="deadline-label">Deadline</label>
                <input
                  class="deadline-input"
                  type="date"
                  value={taskDeadlineInput()}
                  onInput={e => setTaskDeadlineInput(e.currentTarget.value)}
                />
              </div>
            </div>
            <textarea
              class="add-desc"
              placeholder="Description (optional)"
              value={taskDescriptionInput()}
              onInput={e => setTaskDescriptionInput(e.currentTarget.value)}
              rows={2}
            />
          </div>

          {/* Tabs */}
          <div class="tabs-bar">
            {(['all', 'active', 'completed', 'history', 'stats'] as Filter[]).map(f => (
              <button
                class={`tab${activeTab() === f ? ' tab--active' : ''}`}
                onClick={() => { console.log(`%c Tab '${f}' pressed. Calling setActiveTab("${f}")...`, 'color: #fb923c'); setActiveTab(f) }}
              >
                {f === 'all' && 'All'}
                {f === 'active' && 'Active'}
                {f === 'completed' && 'Done'}
                {f === 'history' && 'History'}
                {f === 'stats' && 'Stats'}
                <Show when={f === 'all' && taskList().length > 0}>
                  <span class="tab-badge">{taskList().length}</span>
                </Show>
                <Show when={f === 'active' && countActiveTasks() > 0}>
                  <span class="tab-badge">{countActiveTasks()}</span>
                </Show>
                <Show when={f === 'completed' && getCompletedTasks().length > 0}>
                  <span class="tab-badge tab-badge--green">{getCompletedTasks().length}</span>
                </Show>
                <Show when={f === 'history' && historyList().length > 0}>
                  <span class="tab-badge">{historyList().length}</span>
                </Show>
              </button>
            ))}
          </div>

          {/* Task list – All / Active / Completed */}
          <Show when={activeTab() !== 'history' && activeTab() !== 'stats'}>
            <div class="sort-bar">
              <span class="sort-label">Sort by</span>
              <select class="sort-select" value={sortOption()} onChange={e => setSortOption(e.currentTarget.value as any)}>
                <option value="none">Default</option>
                <option value="priority-desc">Priority (High first)</option>
                <option value="priority-asc">Priority (Low first)</option>
                <option value="deadline">Deadline (earliest)</option>
              </select>
            </div>
            <Show
              when={filterTasksByTab().length > 0}
              fallback={
                <div class="empty-state">
                  <div class="empty-icon">{getEmptyStateMessage().icon}</div>
                  <p class="empty-title">{getEmptyStateMessage().title}</p>
                  <p class="empty-sub">{getEmptyStateMessage().sub}</p>
                </div>
              }
            >
              <ul class="task-list">
                <For each={sortFilteredTasks()}>
                  {task => (
                    <li class={`task${task.completed ? ' task--done' : ''}${checkIfOverdue(task.deadline, task.completed) ? ' task--overdue' : ''}`}>
                      <label class="check-label">
                        <input
                          type="checkbox"
                          class="check-input"
                          checked={task.completed}
                          onChange={() => { console.log(`%c Checkbox for task #${task.id} toggled. Calling toggleTaskCompletion(${task.id})...`, 'color: #4ade80'); toggleTaskCompletion(task.id) }}
                        />
                        <span class="check-box" />
                      </label>
                      <div class="task-body">
                        <div class="task-top">
                          <span class="task-text">{task.text}</span>
                          <span class={`priority-badge priority-badge--${task.priority}`}>
                            {PRIORITY_LABEL[task.priority]}
                          </span>
                        </div>
                        <div class="task-meta">
                          <span class="task-date">Added {formatDateTimeShort(task.createdAt)}</span>
                          <Show when={task.deadline}>
                            <span class={`task-deadline${checkIfOverdue(task.deadline, task.completed) ? ' task-deadline--overdue' : ''}`}>
                              📅 {formatDeadlineDate(task.deadline!)}{checkIfOverdue(task.deadline, task.completed) && ' · Overdue'}
                            </span>
                          </Show>
                        </div>
                        <Show when={task.description}>
                          <p class="task-desc">{task.description}</p>
                        </Show>
                      </div>
                      <button class="btn-edit" onClick={() => { console.log(`%c Button '✏ Edit' pressed for task #${task.id}. Calling openEditModal(${task.id})...`, 'color: #4ade80; font-weight: bold'); openEditModal(task) }} title="Edit task">✏</button>
                      <button class="btn-delete" onClick={() => { console.log(`%c Button '✕ Delete' pressed for task #${task.id}. Calling removeTask(${task.id})...`, 'color: #f87171; font-weight: bold'); removeTask(task.id) }} title="Delete task">✕</button>
                    </li>
                  )}
                </For>
              </ul>
            </Show>

            <Show when={getCompletedTasks().length > 0 && activeTab() !== 'completed'}>
              <div class="card-footer">
                <button class="btn-clear" onClick={() => { console.log(`%c Button 'Clear completed' pressed. Calling removeAllCompletedTasks()...`, 'color: #f87171; font-weight: bold'); removeAllCompletedTasks() }}>
                  Clear {getCompletedTasks().length} completed
                </button>
              </div>
            </Show>
          </Show>

          {/* Stats tab */}
          <Show when={activeTab() === 'stats'}>
            <div class="stats-panel">
              <div class="stat-card">
                <div class="stat-value">{taskList().length}</div>
                <div class="stat-label">Total Tasks</div>
              </div>
              <div class="stat-card stat-card--green">
                <div class="stat-value">{getCompletedTasks().length}</div>
                <div class="stat-label">Completed</div>
              </div>
              <div class="stat-card stat-card--blue">
                <div class="stat-value">{countActiveTasks()}</div>
                <div class="stat-label">Remaining</div>
              </div>
              <Show when={countOverdueTasks() > 0}>
                <div class="stat-card stat-card--red">
                  <div class="stat-value">{countOverdueTasks()}</div>
                  <div class="stat-label">Overdue</div>
                </div>
              </Show>
            </div>
            <Show when={taskList().length > 0}>
              <div class="stats-breakdown">
                <p class="stats-breakdown-title">By Priority</p>
                {(['high', 'medium', 'low'] as Priority[]).map(p => {
                  const total = taskList().filter(t => t.priority === p).length
                  const done = taskList().filter(t => t.priority === p && t.completed).length
                  if (total === 0) return null
                  return (
                    <div class="priority-stat-row">
                      <span class={`priority-badge priority-badge--${p}`}>{PRIORITY_LABEL[p]}</span>
                      <div class="priority-stat-bar-wrap">
                        <div class={`priority-stat-bar priority-stat-bar--${p}`} style={{ width: `${(done / total) * 100}%` }} />
                      </div>
                      <span class="priority-stat-count">{done}/{total}</span>
                    </div>
                  )
                })}
              </div>
            </Show>
          </Show>

          {/* History tab */}
          <Show when={activeTab() === 'history'}>
            <Show
              when={historyList().length > 0}
              fallback={
                <div class="empty-state">
                  <div class="empty-icon">📖</div>
                  <p class="empty-title">No historyList yet</p>
                  <p class="empty-sub">Completed taskList will appear here.</p>
                </div>
              }
            >
              <div class="history-toolbar">
                <label class="check-label">
                  <input type="checkbox" class="check-input" checked={checkIfAllHistorySelected()} onChange={() => { console.log(`%c Checkbox 'Select all historyList' toggled. Calling toggleSelectAllHistory()...`, 'color: #fbbf24'); toggleSelectAllHistory() }} />
                  <span class="check-box check-box--sm" />
                  <span class="history-select-label">Select all</span>
                </label>
                <Show when={selectedHistoryIds().size > 0}>
                  <button class="btn-delete-selected" onClick={() => { console.log(`%c Button 'Delete selected' pressed. Calling removeSelectedHistoryEntries()...`, 'color: #f87171; font-weight: bold'); removeSelectedHistoryEntries() }}>
                    Delete selected ({selectedHistoryIds().size})
                  </button>
                </Show>
              </div>
              <ul class="task-list">
                <For each={historyList()}>
                  {entry => (
                    <li class={`task${entry.completedAt ? ' task--done' : ''}`}>
                      <label class="check-label">
                        <input
                          type="checkbox"
                          class="check-input"
                          checked={selectedHistoryIds().has(entry.hid)}
                          onChange={() => { console.log(`%c Checkbox for historyList entry #${entry.hid} toggled. Calling toggleHistoryCheckbox(${entry.hid})...`, 'color: #fbbf24'); toggleHistoryCheckbox(entry.hid) }}
                        />
                        <span class="check-box check-box--sm" />
                      </label>
                      <div class="task-body">
                        <div class="task-top">
                          <span class="task-text">{entry.text}</span>
                          <span class={`priority-badge priority-badge--${entry.priority}`}>{PRIORITY_LABEL[entry.priority]}</span>
                        </div>
                        <div class="task-meta">
                          <span class="task-date">
                            Added {formatDateTimeShort(entry.createdAt)}
                            {entry.completedAt && <> · Completed {formatDateTimeShort(entry.completedAt)}</>}
                          </span>
                          <Show when={entry.deadline}>
                            <span class="task-deadline">📅 {formatDeadlineDate(entry.deadline!)}</span>
                          </Show>
                        </div>
                      </div>
                      <button class="btn-delete" onClick={() => { console.log(`%c Button '✕ Delete' pressed for historyList entry #${entry.hid}. Calling removeHistoryEntry(${entry.hid})...`, 'color: #f87171; font-weight: bold'); removeHistoryEntry(entry.hid) }} title="Remove from historyList">✕</button>
                    </li>
                  )}
                </For>
              </ul>
            </Show>
          </Show>

        </div>
      </main>

      {/* Confirm modal */}
      <Show when={confirmPopupState()}>
        <div class="modal-overlay" onClick={() => setConfirmPopupState(null)}>
          <div class="modal" onClick={e => e.stopPropagation()}>
            <p class="modal-message">{confirmPopupState()!.message}</p>
            <div class="modal-actions">
              <button class="btn-cancel" onClick={() => { console.log(`%c Button 'Cancel' pressed in confirm modal. Dismissing...`, 'color: #6b7280'); setConfirmPopupState(null) }}>Cancel</button>
              <button class="btn-confirm" onClick={() => { console.log(`%c Button 'Confirm' pressed. Executing the confirmed action and closing modal...`, 'color: #f87171; font-weight: bold'); confirmPopupState()!.onConfirm(); setConfirmPopupState(null) }}>Confirm</button>
            </div>
          </div>
        </div>
      </Show>

      {/* Edit modal */}
      <Show when={editingTaskDraft()}>
        <div class="modal-overlay" onClick={() => setEditingTaskDraft(null)}>
          <div class="modal modal--edit" onClick={e => e.stopPropagation()}>
            <h3 class="modal-title">Edit Task</h3>
            <div class="edit-fields">
              <input
                class="edit-input"
                type="text"
                value={editingTaskDraft()!.text}
                onInput={e => setEditingTaskDraft({ ...editingTaskDraft()!, text: e.currentTarget.value })}
                placeholder="Task name"
              />
              <textarea
                class="edit-desc"
                value={editingTaskDraft()!.description}
                onInput={e => setEditingTaskDraft({ ...editingTaskDraft()!, description: e.currentTarget.value })}
                placeholder="Description (optional)"
                rows={3}
              />
              <div class="edit-row-meta">
                <select
                  class="priority-select"
                  value={editingTaskDraft()!.priority}
                  onChange={e => setEditingTaskDraft({ ...editingTaskDraft()!, priority: e.currentTarget.value as Priority })}
                >
                  <option value="high">🔴 High Priority</option>
                  <option value="medium">🟡 Medium Priority</option>
                  <option value="low">🟢 Low Priority</option>
                </select>
                <div class="deadline-wrap">
                  <label class="deadline-label">Deadline</label>
                  <input
                    class="deadline-input"
                    type="date"
                    value={editingTaskDraft()!.deadline}
                    onInput={e => setEditingTaskDraft({ ...editingTaskDraft()!, deadline: e.currentTarget.value })}
                  />
                </div>
              </div>
            </div>
            <div class="modal-actions">
              <button class="btn-cancel" onClick={() => { console.log(`%c Button 'Cancel' pressed in edit modal. Discarding changes...`, 'color: #6b7280'); setEditingTaskDraft(null) }}>Cancel</button>
              <button class="btn-confirm btn-confirm--save" onClick={() => { console.log(`%c Button 'Save' pressed in edit modal. Calling saveTaskEdits()...`, 'color: #4ade80; font-weight: bold'); saveTaskEdits() }}>Save</button>
            </div>
          </div>
        </div>
      </Show>
    </div>
  )
}

export default App
