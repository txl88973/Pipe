export type ApiSuccess<T> = {
  code: 0;
  message: 'ok';
  data: T;
  requestId: string;
};

export type ApiError = {
  code: number;
  message: string;
  data: null;
  requestId: string;
};

export function ok<T>(requestId: string, data: T): ApiSuccess<T> {
  return {
    code: 0,
    message: 'ok',
    data,
    requestId,
  };
}

export function fail(requestId: string, code: number, message: string): ApiError {
  return {
    code,
    message,
    data: null,
    requestId,
  };
}
