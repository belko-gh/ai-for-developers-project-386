import "@typespec/http";
import "@typespec/openapi";

using TypeSpec.Http;
using TypeSpec.OpenAPI;

@service(#{ title: "Календарь звонков" })
namespace CallCalendar;

model Health {
  status: "ok";
}

@get
@route("/api/health")
@operationId("getHealth")
op getHealth(): Health;

@format("uuid")
@pattern("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$")
scalar MeetingTypeId extends string;

@minValue(5)
@maxValue(120)
@doc("Длительность в минутах, кратная 5.")
scalar MeetingDuration extends integer;

model CreateMeetingTypeRequest {
  ...Record<never>;

  @doc("От 1 до 100 символов после обрезки пробельных символов по краям.")
  name: string;
  durationMinutes: MeetingDuration;
  @maxLength(500)
  description?: string;
}

model MeetingType {
  id: MeetingTypeId;
  @minLength(1)
  @maxLength(100)
  name: string;
  durationMinutes: MeetingDuration;
  @maxLength(500)
  description?: string;
}

enum ErrorCode {
  INVALID_REQUEST,
  UNSUPPORTED_MEDIA_TYPE,
  MEETING_TYPE_NAME_TAKEN,
  MEETING_TYPE_NOT_FOUND,
  ATTEMPT_MISMATCH,
  SLOT_UNAVAILABLE,
  SLOT_TAKEN,
  INTERNAL_ERROR,
}

model FieldError {
  field: string;
  message: string;
}

model ApiError {
  code: ErrorCode;
  message: string;
  fieldErrors?: FieldError[];
}

model ApiErrorResponse<Status extends integer> {
  @statusCode status: Status;
  @body body: ApiError;
}

@post
@route("/api/meeting-types")
@operationId("createMeetingType")
op createMeetingType(@body body: CreateMeetingTypeRequest):
  { @statusCode status: 201; @body body: MeetingType; }
  | ApiErrorResponse<400>
  | ApiErrorResponse<409>
  | ApiErrorResponse<415>
  | ApiErrorResponse<500>;

@get
@route("/api/meeting-types")
@operationId("listMeetingTypes")
op listMeetingTypes():
  {
    @statusCode status: 200;
    @header("Cache-Control") cacheControl: "no-store";
    @body body: MeetingType[];
  }
  | ApiErrorResponse<500>;

scalar CalendarDate extends plainDate;

@pattern("^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$")
@format("date-time")
scalar UtcInstant extends string;

model Slot {
  startAt: UtcInstant;
  endAt: UtcInstant;
}

model AvailabilityDay {
  date: CalendarDate;
  isWorkingDay: boolean;
  @doc("Свободные слоты в порядке возрастания времени начала.")
  slots: Slot[];
}

model Availability {
  timeZone: "Europe/Moscow";
  @minItems(14)
  @maxItems(14)
  @doc("Даты по Москве в порядке возрастания, начиная с текущей даты.")
  days: AvailabilityDay[];
}

@get
@route("/api/meeting-types/{meetingTypeId}/availability")
@operationId("getAvailability")
op getAvailability(@path meetingTypeId: MeetingTypeId):
  {
    @statusCode status: 200;
    @header("Cache-Control") cacheControl: "no-store";
    @body body: Availability;
  }
  | ApiErrorResponse<400>
  | ApiErrorResponse<404>
  | ApiErrorResponse<500>;

@format("uuid")
@pattern("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$")
scalar AttemptId extends string;

@pattern("^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])T([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](\\.[0-9]{1,3})?(Z|[+-]([01][0-9]|2[0-3]):[0-5][0-9])$")
@format("date-time")
scalar BookingInstant extends string;

model CreateMeetingRequest {
  ...Record<never>;
  meetingTypeId: MeetingTypeId;
  startAt: BookingInstant;
  attemptId: AttemptId;
}

model BookingConfirmation {
  meetingTypeId: MeetingTypeId;
  meetingTypeName: string;
  startAt: UtcInstant;
  endAt: UtcInstant;
}

@post
@route("/api/meetings")
@operationId("createMeeting")
op createMeeting(@body body: CreateMeetingRequest):
  { @statusCode status: 201; @body body: BookingConfirmation; }
  | ApiErrorResponse<400>
  | ApiErrorResponse<404>
  | ApiErrorResponse<409>
  | ApiErrorResponse<415>
  | ApiErrorResponse<422>
  | ApiErrorResponse<500>;

model UpcomingMeeting {
  meetingTypeName: string;
  startAt: UtcInstant;
  endAt: UtcInstant;
}

@get
@route("/api/meetings/upcoming")
@operationId("listUpcomingMeetings")
@doc("Встречи всех типов, начало которых строго позже текущего времени, по возрастанию времени начала.")
op listUpcomingMeetings():
  {
    @statusCode status: 200;
    @header("Cache-Control") cacheControl: "no-store";
    @body body: UpcomingMeeting[];
  }
  | ApiErrorResponse<500>;
