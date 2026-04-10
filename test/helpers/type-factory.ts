export const createTypedMock = <T extends object>(partial: Partial<T> = {}): jest.Mocked<T> =>
  partial as jest.Mocked<T>;
