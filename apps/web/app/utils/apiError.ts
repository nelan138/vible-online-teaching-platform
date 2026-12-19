/** An API failure with the fields the UI branches on. */
export class ApiError extends Error {
   constructor(
      message: string,
      readonly statusCode: number,
      readonly code: string | undefined,
      readonly issues: unknown[] | undefined,
   ) {
      super(message);
   }
}
