export class ApiError extends Error {
  constructor(
    public message: string,
    public status: number
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export class ApiValidationError extends Error {
  constructor(
    public message: string,
    public errors: { field: string; message: string }[]
  ) {
    super(message)
    this.name = 'ApiValidationError'
  }
}
