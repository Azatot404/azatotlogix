export interface ErrorDiagnosticDetails {
  code?: string;
  status?: number;
  endpoint?: string;
  where?: string;
  frontendWhere?: string;
  technicalMessage?: string;
  timestamp?: string;
}

export class AppDiagnosticError extends Error {
  code?: string;
  status?: number;
  endpoint?: string;
  where?: string;
  frontendWhere?: string;
  technicalMessage?: string;
  timestamp: string;

  constructor(message: string, details: ErrorDiagnosticDetails = {}) {
    super(message);
    this.name = "AppDiagnosticError";
    this.code = details.code;
    this.status = details.status;
    this.endpoint = details.endpoint;
    this.where = details.where;
    this.frontendWhere = details.frontendWhere;
    this.technicalMessage = details.technicalMessage;
    this.timestamp = details.timestamp || getMskNowString();
  }
}

function getMskNowString(): string {
  try {
    return `${new Intl.DateTimeFormat("ru-RU", {
      timeZone: "Europe/Moscow",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date())} МСК`;
  } catch {
    return new Date().toISOString();
  }
}

export function translateErrorMessage(
  rawMessage: unknown,
  fallbackRu: string,
): { message: string; technicalMessage?: string } {
  const raw =
    rawMessage instanceof Error
      ? rawMessage.message
      : typeof rawMessage === "string"
        ? rawMessage
        : "";
  const trimmed = raw.trim();
  if (!trimmed) {
    return { message: fallbackRu };
  }

  if (
    /failed to fetch|load failed|networkerror|network request failed|err_connection|econnrefused/i.test(
      trimmed,
    )
  ) {
    return {
      message:
        "Не удалось связаться с сервером. Проверьте подключение к интернету или доступность сервера.",
      technicalMessage: trimmed,
    };
  }

  if (/abort|timeout|timed out/i.test(trimmed)) {
    return {
      message: "Превышено время ожидания ответа от сервера. Попробуйте ещё раз.",
      technicalMessage: trimmed,
    };
  }

  if (/unexpected token|json\.parse|is not valid json/i.test(trimmed)) {
    return {
      message:
        "Сервер вернул некорректный ответ (не JSON). Передайте ошибку разработчику.",
      technicalMessage: trimmed,
    };
  }

  if (/unauthorized|401/i.test(trimmed)) {
    return {
      message: "Сессия истекла или требуется вход в систему. Обновите страницу и войдите заново.",
      technicalMessage: trimmed,
    };
  }

  if (/forbidden|403/i.test(trimmed)) {
    return {
      message: "Недостаточно прав для выполнения этого действия.",
      technicalMessage: trimmed,
    };
  }

  if (/internal server error|500/i.test(trimmed) && !/[а-яё]/i.test(trimmed)) {
    return {
      message: "Внутренняя ошибка сервера. Передайте подробности разработчику.",
      technicalMessage: trimmed,
    };
  }

  if (/[а-яё]/i.test(trimmed)) {
    return { message: trimmed };
  }

  return {
    message: fallbackRu,
    technicalMessage: trimmed,
  };
}

export function toDiagnosticError(
  err: unknown,
  fallbackRu: string,
  frontendWhere?: string,
): AppDiagnosticError {
  if (err instanceof AppDiagnosticError) {
    if (frontendWhere && !err.frontendWhere) {
      err.frontendWhere = frontendWhere;
    }
    return err;
  }

  const rawMsg = err instanceof Error ? err.message : String(err || "");
  const { message, technicalMessage } = translateErrorMessage(
    rawMsg,
    fallbackRu,
  );

  return new AppDiagnosticError(message, {
    code:
      /failed to fetch|load failed|networkerror/i.test(rawMsg)
        ? "NETWORK_ERROR"
        : err instanceof Error && err.name
          ? err.name
          : "CLIENT_ERROR",
    frontendWhere,
    technicalMessage: technicalMessage || (rawMsg && rawMsg !== message ? rawMsg : undefined),
  });
}

export async function parseApiErrorResponse(
  res: Response,
  fallbackRu: string,
  frontendWhere: string,
  endpoint: string,
): Promise<AppDiagnosticError> {
  const status = res.status;
  let parsedBody: {
    error?: string;
    message?: string;
    code?: string;
    details?: ErrorDiagnosticDetails;
  } | null = null;
  let rawText = "";

  try {
    rawText = await res.text();
    if (rawText) {
      parsedBody = JSON.parse(rawText);
    }
  } catch {
    // Оставляем rawText как техническую деталь
  }

  const rawServerMsg =
    parsedBody?.error || parsedBody?.message || rawText || "";
  const { message, technicalMessage } = translateErrorMessage(
    rawServerMsg,
    fallbackRu,
  );

  const details = parsedBody?.details || {};

  return new AppDiagnosticError(message, {
    code: parsedBody?.code || `HTTP_${status}`,
    status,
    endpoint: details.endpoint || endpoint,
    where: details.where,
    frontendWhere,
    technicalMessage:
      details.technicalMessage ||
      technicalMessage ||
      (rawServerMsg && rawServerMsg !== message ? rawServerMsg.slice(0, 400) : undefined),
    timestamp: details.timestamp,
  });
}

export function formatDiagnosticText(
  err: unknown,
  fallbackFrontendWhere?: string,
): string {
  const diag = toDiagnosticError(
    err,
    "Произошла непредвиденная ошибка",
    fallbackFrontendWhere,
  );

  const lines = [
    "Ошибка в разделе «Путевые листы»",
    `Описание: ${diag.message}`,
    `Время: ${diag.timestamp}`,
  ];

  const frontLoc = diag.frontendWhere || fallbackFrontendWhere;
  if (frontLoc) {
    lines.push(`Где на сайте (фронтенд): ${frontLoc}`);
  }
  if (diag.endpoint || diag.status) {
    const reqParts = [
      diag.endpoint || null,
      diag.status ? `HTTP ${diag.status}` : null,
    ].filter(Boolean);
    lines.push(`Запрос к серверу: ${reqParts.join(" · ")}`);
  }
  if (diag.where) {
    lines.push(`Где смотреть на сервере (бэкенд): ${diag.where}`);
  }
  if (diag.code) {
    lines.push(`Код ошибки: ${diag.code}`);
  }
  if (diag.technicalMessage) {
    lines.push(`Техническая деталь: ${diag.technicalMessage}`);
  }

  return lines.join("\n");
}
