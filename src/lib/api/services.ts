import type {
  GetServicesResponse,
  PutServiceOrderRequest,
  ServiceRequest,
  ServiceResponse,
} from '../../types/api'
import type { ServiceTexts } from '../../types/service'
import { api_fetch } from './fetch'

const path = (id: string) => `/v1/admin/services/${encodeURIComponent(id)}`
const translation_path = (id: string) => `${path(id)}/translations/en`

// Every service of both tabs that is not deleted, in the order of the website. No paging.
export function get_services(abort_signal?: AbortSignal) {
  return api_fetch<GetServicesResponse>('/v1/admin/services', {
    method: 'GET',
    signal: abort_signal,
  })
}

export function get_service(id: string, abort_signal?: AbortSignal) {
  return api_fetch<ServiceResponse>(path(id), { method: 'GET', signal: abort_signal })
}

// Creates a draft at the end of its tab.
export function post_service(request: ServiceRequest) {
  return api_fetch<ServiceResponse>('/v1/admin/services', {
    method: 'POST',
    body: JSON.stringify(request),
  })
}

export function put_service(id: string, request: ServiceRequest) {
  return api_fetch<ServiceResponse>(path(id), { method: 'PUT', body: JSON.stringify(request) })
}

// Returns the services of the group in the new order.
export function put_service_order(request: PutServiceOrderRequest) {
  return api_fetch<GetServicesResponse>('/v1/admin/services/order', {
    method: 'PUT',
    body: JSON.stringify(request),
  })
}

export function publish_service(id: string) {
  return api_fetch<ServiceResponse>(`${path(id)}/publish`, { method: 'POST' })
}

export function unpublish_service(id: string) {
  return api_fetch<ServiceResponse>(`${path(id)}/unpublish`, { method: 'POST' })
}

// 204 with no body.
export function delete_service(id: string) {
  return api_fetch<void>(path(id), { method: 'DELETE' })
}

// Every request below returns the whole service, Czech texts included.

export function put_service_translation(id: string, request: ServiceTexts) {
  return api_fetch<ServiceResponse>(translation_path(id), {
    method: 'PUT',
    body: JSON.stringify(request),
  })
}

export function publish_service_translation(id: string) {
  return api_fetch<ServiceResponse>(`${translation_path(id)}/publish`, { method: 'POST' })
}

export function unpublish_service_translation(id: string) {
  return api_fetch<ServiceResponse>(`${translation_path(id)}/unpublish`, { method: 'POST' })
}

export function delete_service_translation(id: string) {
  return api_fetch<ServiceResponse>(translation_path(id), { method: 'DELETE' })
}
