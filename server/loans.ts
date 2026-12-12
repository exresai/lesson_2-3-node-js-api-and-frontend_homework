import type { Loan, Snapshot } from '../shared/loan.ts'
import { STOCK } from './seed.ts'
import { store } from './store.ts'
import { HttpError } from './http.ts'
import { randomUUID } from 'node:crypto'

// Чтение уже работает. Параметры URL понадобятся только для бонуса Д1.
export async function listLoans(url: URL): Promise<Snapshot> {
  const statuses = url.searchParams.getAll('status')
  const status = url.searchParams.get('status')

  if (statuses.length > 1 || (status !== null && status !== 'all' && status !== 'active' && status !== 'returned')) {
    throw new HttpError(400, 'INVALID_FILTER', 'Некорректный параметр status.')
  }

  const loans = await store.list()

  if (status === 'active' || status === 'returned') {
    return {
      stock: STOCK,
      loans: loans.filter(loan => loan.status === status),
    }
  }

  return {
    stock: STOCK,
    loans,
  }
}

// А1: проверка выдачи и доступного остатка.
export async function createLoan(body: unknown): Promise<Loan> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new HttpError(400, 'INVALID_INPUT', 'Ожидается объект с данными выдачи.')
  }

  const { borrower, quantity } = body as Record<string, unknown>

  if (typeof borrower !== 'string' || borrower.trim() === '') {
    throw new HttpError(400, 'INVALID_INPUT', 'Укажите имя получателя.')
  }

  if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1 || quantity > 3) {
    throw new HttpError(400, 'INVALID_INPUT', 'Количество микрофонов должно быть целым числом от 1 до 3.')
  }

  return store.edit((draft) => {
    const occupied = draft
      .filter(loan => loan.status === 'active')
      .reduce((sum, loan) => sum + loan.quantity, 0)

    const available = STOCK - occupied

    if (quantity > available) {
      throw new HttpError(409, 'NOT_ENOUGH_STOCK', 'Недостаточно свободных микрофонов.')
    }

    const loan: Loan = {
      id: randomUUID(),
      borrower: borrower.trim(),
      quantity,
      status: 'active',
    }

    draft.push(loan)

    return loan
  })
}

// А2: возврат оборудования и повторный запрос.
export async function returnLoan(id: string, body: unknown): Promise<Loan> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new HttpError(400, 'INVALID_RETURN', 'Некорректные данные возврата.')
  }

  const { status } = body as Record<string, unknown>

  if (status !== 'returned') {
    throw new HttpError(400, 'INVALID_RETURN', 'Допустимый статус возврата — returned.')
  }

  return store.edit((draft) => {
    const loan = draft.find(item => item.id === id)

    if (!loan) {
      throw new HttpError(404, 'NOT_FOUND', 'Выдача не найдена.')
    }

    if (loan.status === 'returned') {
      return loan
    }

    loan.status = 'returned'

    return loan
  })
}

