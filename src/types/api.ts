import type { AboutPageStat, AboutPageStatLabel, AdminAboutPage } from './about-page'
import type { AdminAnnualReport } from './annual-report'
import type { AdminArticle, ArticleStatus } from './article'
import type { AdminContactsPage, OfficeHours } from './contacts-page'
import type { AdminCourse, CourseProgramBlock, CourseStatus } from './course'
import type { AdminCourseFeedback, AdminEducationPage, EducationStep } from './education'
import type { AdminMediaItem } from './media'
import type {
  AdminDocument,
  AdminPage,
  AdminPageMinimal,
  AdminPlacement,
  DocumentLanguage,
  PlacementItemKind,
  PlacementName,
} from './page'
import type { AdminService, ServiceGroup, ServiceTexts } from './service'
import type { Staff } from './staff'
import type { AdminFunder, AdminProject, AdminSupportYear } from './support'

type ApiResponse<T> = {
  data: T
}

export type PostLoginRequest = { email: string; password: string }

export type GetSessionResponse = ApiResponse<Staff>

// `domain.Session` in persefona-api: the login, refresh and password change body. The tokens
// themselves only ever arrive as HttpOnly cookies.
export type Session = { staff: Staff; access_expires_in: number; refresh_expires_in: number }

// `ChangeEmailRequest` in persefona-api. The account is always the signed-in one.
export type PatchProfileEmailRequest = { email: string; current_password: string }

export type PatchProfileEmailResponse = ApiResponse<Staff>

// `ChangePasswordRequest` in persefona-api.
export type PatchProfilePasswordRequest = { current_password: string; new_password: string }

export type PatchProfilePasswordResponse = ApiResponse<Session>

export type GetArticlesRequest = { status?: ArticleStatus; limit?: number; offset?: number }

export type GetArticlesResponse = ApiResponse<AdminArticle[]>

export type GetArticleResponse = ApiResponse<AdminArticle>

// `ArticleRequest` in persefona-api. The API generates the slug; there is no slug field. When
// `reading_minutes` is omitted the API computes it from the content; this app never sends it.
// `cover_image_alt` describes the cover, which has its own endpoints; this app always sends the
// field's trimmed value, empty when there is no description.
export type ArticleRequest = {
  title: string
  perex: string
  content_html: string
  reading_minutes?: number
  cover_image_alt?: string
}

export type PostArticleResponse = ApiResponse<AdminArticle>

export type PutArticleResponse = ApiResponse<AdminArticle>

export type PutArticleCoverResponse = ApiResponse<AdminArticle>

export type DeleteArticleCoverResponse = ApiResponse<AdminArticle>

export type GetCoursesRequest = { status?: CourseStatus; limit?: number; offset?: number }

export type GetCoursesResponse = ApiResponse<AdminCourse[]>

export type GetCourseResponse = ApiResponse<AdminCourse>

// `CourseRequest` in persefona-api. The API generates the slug and places a new course at the end
// of the list; the order changes only through `PutCourseOrderRequest`.
export type CourseRequest = {
  field: string
  title: string
  lead: string
  hours: string
  meta: string[]
  detail_lead: string
  for_whom: string[]
  outcome: string[]
  program: CourseProgramBlock[]
  lektor: string
}

export type PostCourseResponse = ApiResponse<AdminCourse>

export type PutCourseResponse = ApiResponse<AdminCourse>

// `CourseOrderRequest` in persefona-api: every course that is not deleted, drafts included, each
// exactly once, in the new order.
export type PutCourseOrderRequest = { ids: string[] }

export type PutCourseOrderResponse = ApiResponse<AdminCourse[]>

export type GetAboutPageResponse = ApiResponse<AdminAboutPage>

// `AboutPageRequest` in persefona-api. A missing field is kept. `null` clears only `stats_year`, and
// only while there are no figures; `stats` is always sent whole and replaces the stored list.
export type PatchAboutPageRequest = {
  text_html?: string
  stats_year?: number | null
  stats?: AboutPageStat[]
  photo_alt?: string
}

export type PatchAboutPageResponse = ApiResponse<AdminAboutPage>

export type PutAboutPagePhotoResponse = ApiResponse<AdminAboutPage>

export type DeleteAboutPagePhotoResponse = ApiResponse<AdminAboutPage>

// `AboutPageTranslationRequest` in persefona-api: always the whole translation. A figure with an
// empty `label` is stored as not translated.
export type PutAboutPageTranslationRequest = {
  text_html: string
  stats_labels: AboutPageStatLabel[]
  photo_alt: string
}

// Every change of a translation returns the whole page.
export type AboutPageTranslationResponse = ApiResponse<AdminAboutPage>

export type GetContactsPageResponse = ApiResponse<AdminContactsPage>

// `ContactsPageRequest` in persefona-api. A missing field is kept, an empty one clears the part;
// `null` is refused. `office_hours` is always sent whole and replaces the stored list.
export type PatchContactsPageRequest = {
  office_hours?: OfficeHours[]
  office_note?: string
  directions_html?: string
  outreach_html?: string
}

export type PatchContactsPageResponse = ApiResponse<AdminContactsPage>

// Always the whole translation; an empty text is stored as not translated.
export type PutContactsPageTranslationRequest = {
  office_note: string
  directions_html: string
  outreach_html: string
}

// Every change of a translation returns the whole page.
export type ContactsPageTranslationResponse = ApiResponse<AdminContactsPage>

export type GetAnnualReportsResponse = ApiResponse<AdminAnnualReport[]>

export type GetAnnualReportResponse = ApiResponse<AdminAnnualReport>

// `AnnualReportRequest` in persefona-api, for creating a draft and for changing its year. The year
// runs from 1990 to the current year and is unique among reports that are not deleted.
export type AnnualReportRequest = { year: number }

export type PostAnnualReportResponse = ApiResponse<AdminAnnualReport>

export type PatchAnnualReportResponse = ApiResponse<AdminAnnualReport>

export type PutAnnualReportFileResponse = ApiResponse<AdminAnnualReport>

export type AnnualReportTransitionResponse = ApiResponse<AdminAnnualReport>

export type GetFundersResponse = ApiResponse<AdminFunder[]>

export type FunderResponse = ApiResponse<AdminFunder>

// `FunderRequest` in persefona-api. A missing field is kept; `logo_alt: null` clears the text.
// The name is unique among funders, case ignored. The logo has its own endpoints.
export type FunderRequest = { name?: string; logo_alt?: string | null }

export type GetProjectsResponse = ApiResponse<AdminProject[]>

export type ProjectResponse = ApiResponse<AdminProject>

// `ProjectRequest` in persefona-api. A missing field is kept; `null` clears `ends_on` (no known
// end) or `funder_id` (no funder). This app always sends every field.
export type ProjectRequest = {
  title?: string
  perex?: string
  starts_on?: string
  ends_on?: string | null
  funder_id?: string | null
}

export type GetSupportYearsResponse = ApiResponse<AdminSupportYear[]>

export type SupportYearResponse = ApiResponse<AdminSupportYear>

// `SupportYearRequest` in persefona-api: the year (2005 to next year, unique) and its intro.
export type SupportYearRequest = { year?: number; intro?: string }

// `SupportYearProjectsRequest`: the whole list of the year in the website's order, each id once.
export type PutSupportYearProjectsRequest = { project_ids: string[] }

export type GetPagesResponse = ApiResponse<AdminPageMinimal[]>

export type PageResponse = ApiResponse<AdminPage>

// `PageRequest` in persefona-api, always the whole page. A draft needs only its title. The slug
// follows the title until the first publication.
export type PageRequest = {
  title: string
  lead: string
  content_html: string
  effective_on: string | null
}

// `PageDocumentsRequest`: every attachment in the order of the website, each id once.
export type PutPageDocumentsRequest = { document_ids: string[] }

export type GetDocumentsResponse = ApiResponse<AdminDocument[]>

export type DocumentResponse = ApiResponse<AdminDocument>

// `DocumentRequest` in persefona-api. The PDF has its own endpoint.
export type DocumentRequest = { title: string; language: DocumentLanguage }

// `PlacementsRequest`: every place that links to one page or document. A new link goes to the end of
// its list, the order of the others is kept.
export type PutRecordPlacementsRequest = { placements: PlacementName[] }

export type PlacementResponse = ApiResponse<AdminPlacement>

// `PlacementRequest`: the whole placement in the order of the website, each item once.
export type PutPlacementRequest = { items: { kind: PlacementItemKind; id: string }[] }

export type GetServicesResponse = ApiResponse<AdminService[]>

export type ServiceResponse = ApiResponse<AdminService>

// `HelpServiceRequest` in persefona-api, always the whole service. A draft needs only its title. A
// service that changes its group goes to the end of the new one.
export type ServiceRequest = ServiceTexts & { group: ServiceGroup }

// `HelpServiceOrderRequest`: every service of the group in the order of the website, each id once.
export type PutServiceOrderRequest = { group: ServiceGroup; ids: string[] }

export type EducationPageResponse = ApiResponse<AdminEducationPage>

// `EducationPageRequest`: only the fields to change. `steps` is always the whole list; `photo_alt`
// can be sent only while there is a photo.
export type PatchEducationPageRequest = { steps?: EducationStep[]; photo_alt?: string }

export type GetFeedbacksResponse = ApiResponse<AdminCourseFeedback[]>

export type FeedbackResponse = ApiResponse<AdminCourseFeedback>

// `CourseFeedbackRequest`, always the whole feedback. `confirm_consent` true confirms the consent to
// exactly the quote, signature and course of the request, false takes it back. Without it the API
// keeps the confirmation only while these three stay the same.
export type FeedbackRequest = Pick<
  AdminCourseFeedback,
  'quote' | 'signature' | 'course' | 'consent_given_on' | 'consent_form'
> & { confirm_consent?: boolean }

export type GetMediaItemsResponse = ApiResponse<AdminMediaItem[]>

export type MediaItemResponse = ApiResponse<AdminMediaItem>

// `MediaItemRequest`, always the whole item; a draft needs every field too.
export type MediaItemRequest = Pick<AdminMediaItem, 'outlet' | 'title' | 'date' | 'kind' | 'url'>
