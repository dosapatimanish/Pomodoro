import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { beforeEach, describe, expect, it } from 'vitest'
import { TimerScreen } from '../components/TimerScreen'
import { makeStore } from '../store'

const setup = () => {
  const store = makeStore(false)
  render(
    <Provider store={store}>
      <TimerScreen onStats={() => {}} onSettings={() => {}} miniOpen={false} onMini={() => {}} />
    </Provider>,
  )
  return store
}

beforeEach(() => localStorage.clear())

describe('timer screen', () => {
  it('shows 25:00 and the goal status', () => {
    setup()
    expect(screen.getByRole('button', { name: /Length 25:00/ })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('0 of 8 today')
  })

  it('typing 45 sets 45:00, typing 50:00 sets 50:00, Focus only', async () => {
    const store = setup()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /Length 25:00/ }))
    await user.keyboard('{Control>}a{/Control}45{Enter}')
    expect(store.getState().timer.override).toBe(2700)
    await user.click(screen.getByRole('button', { name: /Length 45:00/ }))
    await user.keyboard('{Control>}a{/Control}50:00{Enter}')
    expect(store.getState().timer.override).toBe(3000)
    expect(screen.getByRole('button', { name: /Length 50:00/ })).toBeInTheDocument()
  })

  it('invalid length keeps the old value and explains', async () => {
    const store = setup()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /Length 25:00/ }))
    await user.keyboard('{Control>}a{/Control}999{Enter}')
    expect(store.getState().timer.override).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent('Enter a length from 0:05 to 180:00.')
  })

  it('Start becomes Pause, Stop appears, Resume after pause', async () => {
    setup()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Start' }))
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Pause' }))
    expect(screen.getByRole('button', { name: 'Resume' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Stop' }))
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument()
  })

  it('the scale is a keyboard slider while stopped', async () => {
    const store = setup()
    const user = userEvent.setup()
    screen.getByRole('slider').focus()
    await user.keyboard('{ArrowRight}{PageUp}')
    expect(store.getState().timer.override).toBe(31 * 60)
    await user.keyboard('{ArrowLeft}')
    expect(store.getState().timer.override).toBe(30 * 60)
  })
})

describe('mode switching', () => {
  it('a one-off edit returns to the default when the mode changes', async () => {
    setup()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /Length 25:00/ }))
    await user.keyboard('{Control>}a{/Control}45{Enter}')
    expect(screen.getByRole('button', { name: /Length 45:00/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Short break' }))
    expect(screen.getByRole('button', { name: /Length 05:00/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Length 05:00/ }))
    await user.keyboard('{Control>}a{/Control}10{Enter}')
    await user.click(screen.getByRole('button', { name: 'Focus' }))
    expect(screen.getByRole('button', { name: /Length 25:00/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Short break' }))
    expect(screen.getByRole('button', { name: /Length 05:00/ })).toBeInTheDocument()
  })
  it('an edited length is what a session uses', async () => {
    const store = setup()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /Length 25:00/ }))
    await user.keyboard('{Control>}a{/Control}50:00{Enter}')
    await user.click(screen.getByRole('button', { name: 'Start' }))
    expect(store.getState().timer.durationMs).toBe(3000_000)
  })
})
