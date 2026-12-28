import type { PlacementResponse, PutPlacementRequest } from '../../types/api'
import type { PlacementName } from '../../types/page'
import { api_fetch } from './fetch'

const path = (placement: PlacementName) => `/v1/admin/placements/${placement}`

export function get_placement(placement: PlacementName, abort_signal?: AbortSignal) {
  return api_fetch<PlacementResponse>(path(placement), { method: 'GET', signal: abort_signal })
}

// Replaces the items and their order in one step. The website shows the change at once.
export function put_placement(placement: PlacementName, request: PutPlacementRequest) {
  return api_fetch<PlacementResponse>(path(placement), {
    method: 'PUT',
    body: JSON.stringify(request),
  })
}
