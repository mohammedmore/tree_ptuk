export function readRegisteredTableRows(
  page: any,
): Promise<Array<{ courseId: string; section: string; rawText: string }>>;

export function checkOnlineRegistrationStatus(
  studentId: string,
  password: string,
  options?: Record<string, any>,
): Promise<{
  isOpen: boolean;
  status: string;
  message: string;
  rawNotice?: string;
}>;

export function executeRealEdugateRegistration(params: {
  studentId: string;
  password: string;
  items?: any[];
  plans?: Record<string, any>;
  options?: Record<string, any>;
}): Promise<any>;
