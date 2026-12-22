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
@pattern("^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$")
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
