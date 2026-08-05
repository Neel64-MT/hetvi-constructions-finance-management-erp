export interface ApiMeta {
  requestId: string
  timestamp: string
}

export interface FieldValidationError {
  field: string
  message: string
}

export interface ApiEnvelope<T> {
  success: boolean
  message: string
  data: T
  meta: ApiMeta
  errors: FieldValidationError[] | unknown | null
}

export interface Paginated<T> {
  items: T[]
  page: number
  limit: number
  total: number
  totalPages: number
}
