import type { AdminCourse } from '../../types/course'
import type {
  CourseRequest,
  GetCourseResponse,
  GetCoursesRequest,
  GetCoursesResponse,
  PostCourseResponse,
  PutCourseOrderResponse,
  PutCourseResponse,
} from '../../types/api'
import { api_fetch } from './fetch'

// The largest page the API serves. It reports no total, so a shorter page is the only sign of the
// last one.
export const COURSES_PAGE_LIMIT = 100

export function get_courses(request: GetCoursesRequest = {}, abort_signal?: AbortSignal) {
  const params = new URLSearchParams()
  if (request.status) {
    params.set('status', request.status)
  }
  if (request.limit !== undefined) {
    params.set('limit', String(request.limit))
  }
  if (request.offset !== undefined) {
    params.set('offset', String(request.offset))
  }

  const query = params.size > 0 ? `?${params}` : ''
  return api_fetch<GetCoursesResponse>(`/v1/admin/courses${query}`, {
    method: 'GET',
    signal: abort_signal,
  })
}

export function get_course(id: string, abort_signal?: AbortSignal) {
  return api_fetch<GetCourseResponse>(`/v1/admin/courses/${encodeURIComponent(id)}`, {
    method: 'GET',
    signal: abort_signal,
  })
}

export function post_course(request: CourseRequest) {
  return api_fetch<PostCourseResponse>('/v1/admin/courses', {
    method: 'POST',
    body: JSON.stringify(request),
  })
}

export function put_course(id: string, request: CourseRequest) {
  return api_fetch<PutCourseResponse>(`/v1/admin/courses/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(request),
  })
}

type CourseTransitionResponse = { data: AdminCourse }

export function publish_course(id: string) {
  return api_fetch<CourseTransitionResponse>(
    `/v1/admin/courses/${encodeURIComponent(id)}/publish`,
    { method: 'POST' }
  )
}

export function unpublish_course(id: string) {
  return api_fetch<CourseTransitionResponse>(
    `/v1/admin/courses/${encodeURIComponent(id)}/unpublish`,
    { method: 'POST' }
  )
}

// The API answers 204 with no body, which api_fetch resolves as undefined.
export function delete_course(id: string) {
  return api_fetch<void>(`/v1/admin/courses/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

// Saves the order of the website's course list. `ids` must hold every course that is not deleted,
// drafts included, each once; the API answers with the whole list in the new order.
export function put_course_order(ids: string[]) {
  return api_fetch<PutCourseOrderResponse>('/v1/admin/courses/order', {
    method: 'PUT',
    body: JSON.stringify({ ids }),
  })
}

// Walks every page of the list and returns it in the order of the website. A failed page rejects the whole call,
// so a caller never gets a list that silently stops short. A course that moves between pages while
// they are read is kept once.
export async function get_all_courses(abort_signal?: AbortSignal) {
  const courses = new Map<string, AdminCourse>()

  for (let offset = 0; ; offset += COURSES_PAGE_LIMIT) {
    const { data } = await get_courses({ limit: COURSES_PAGE_LIMIT, offset }, abort_signal)

    const known_count = courses.size
    for (const course of data) {
      if (!courses.has(course.id)) {
        courses.set(course.id, course)
      }
    }

    if (data.length < COURSES_PAGE_LIMIT) {
      // Sorted again, as a reorder between two pages could leave them out of step.
      return [...courses.values()].sort(
        (a, b) => a.position - b.position || Number(a.id) - Number(b.id)
      )
    }

    // A full page with nothing new means the API is not advancing through the offset; stop rather
    // than request the same page forever.
    if (courses.size === known_count) {
      throw new Error(`Course pagination did not advance at ${offset}.`)
    }
  }
}
