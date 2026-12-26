import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import { RequestError } from '@/lib/request.ts'
import { ActionForm } from './ActionForm.tsx'

test('prevents native submission before hydration and keeps credentials out of URLs', () => {
  const wrapper = document.createElement('div')
  wrapper.innerHTML = renderToStaticMarkup(
    <ActionForm submit="Register" busy="Registering" onSubmit={vi.fn()}>
      <input name="password" type="password" />
    </ActionForm>,
  )
  expect(wrapper.querySelector('form')?.method).toBe('post')
  expect(wrapper.querySelector('button')).toBeDisabled()
})

test('sends once however often it is pressed, and says what went wrong', async () => {
  let fail = (_error: Error) => {}
  const onSubmit = vi.fn((_fields: Record<string, string>) => new Promise<void>((_resolve, reject) => (fail = reject)))
  render(
    <ActionForm submit="Join" busy="Joining" onSubmit={onSubmit}>
      <input name="name" defaultValue="Asha" />
    </ActionForm>,
  )
  await userEvent.dblClick(screen.getByRole('button', { name: 'Join' }))
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ name: 'Asha' })
  expect(screen.getByRole('button', { name: 'Joining' })).toBeDisabled()
  await act(async () => fail(new RequestError('space-full', 'This space is full.')))
  expect(await screen.findByText('This space is full.')).toBeVisible()
  expect(await screen.findByRole('button', { name: 'Join' })).toBeEnabled()
})
