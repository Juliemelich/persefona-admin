import { vi } from 'vitest'

// Test double for XMLHttpRequest, imported only by unit tests. Each instance records what the code
// under test sent, and the test drives upload progress and the outcome by hand.
export class FakeXhr extends EventTarget {
  static instances: FakeXhr[] = []

  method = ''
  url = ''
  withCredentials = false
  request_headers = new Headers()
  body: XMLHttpRequestBodyInit | Document | null | undefined = undefined
  is_sent = false
  is_aborted = false
  status = 0
  statusText = ''
  responseText = ''
  upload = new EventTarget()

  constructor() {
    super()
    FakeXhr.instances.push(this)
  }

  open(method: string, url: string | URL) {
    this.method = method
    this.url = url.toString()
  }

  setRequestHeader(name: string, value: string) {
    this.request_headers.append(name, value)
  }

  send(body?: XMLHttpRequestBodyInit | Document | null) {
    this.body = body
    this.is_sent = true
  }

  abort() {
    this.is_aborted = true
    this.dispatchEvent(new Event('abort'))
  }

  progress(loaded: number, total: number, length_computable = true) {
    this.upload.dispatchEvent(
      Object.assign(new Event('progress'), { loaded, total, lengthComputable: length_computable })
    )
  }

  respond(status: number, body: unknown, status_text = '') {
    this.status = status
    this.statusText = status_text
    this.responseText = body === undefined ? '' : JSON.stringify(body)
    this.dispatchEvent(new Event('load'))
  }

  fail() {
    this.dispatchEvent(new Event('error'))
  }
}

// The nth XMLHttpRequest the code under test creates. Requests start after awaited work such as a
// session refresh, so this waits until that one exists and has been sent.
export async function next_xhr(index: number) {
  await vi.waitFor(() => {
    if (!FakeXhr.instances[index]?.is_sent) {
      throw new Error(`XMLHttpRequest ${index} has not been sent.`)
    }
  })
  return FakeXhr.instances[index]
}
