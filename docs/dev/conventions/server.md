# Server conventions

## API handlers

Keep handlers focused on HTTP. Check authentication and any required role, parse and validate the request, call the service, and return the response. Leave business rules and database queries to services.

For example, `POST /api/enrollments` checks that the caller is a student, validates the invite code format, and calls `requestEnrollment`. The service looks up the course and decides whether the student can apply.

## Services

Services sit between API handlers and database queries. They enforce business rules, check whether the caller can act on a specific resource, and run the queries. Use a transaction when related database changes must succeed or fail together.

For example, the enrollment review handler checks that the caller is a teacher. The `reviewEnrollment` service checks that the teacher owns the course and updates the enrollment only if the request is pending.
