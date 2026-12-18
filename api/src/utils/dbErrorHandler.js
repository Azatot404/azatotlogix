const MSK_TIME_ZONE = "Europe/Moscow";

function getMskTimestamp() {
  try {
    const parts = new Intl.DateTimeFormat("ru-RU", {
      timeZone: MSK_TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date());
    return `${parts} МСК`;
  } catch {
    return new Date().toISOString();
  }
}

const RAW_MESSAGE_TRANSLATIONS = [
  [/unauthorized/i, "Требуется вход в систему (сессия истекла или отсутствует токен)"],
  [/forbidden/i, "Недостаточно прав для выполнения этого действия"],
  [/gotenberg/i, "Не удалось сформировать PDF-файл на сервере печати (Gotenberg)"],
  [/econnrefused|etimedout|protocol_connection_lost/i, "Нет подключения к базе данных или смежному сервису"],
  [/incorrect datetime value|incorrect date value/i, "Некорректный формат даты или времени"],
  [/cannot be null/i, "Не заполнено одно из обязательных полей"],
  [/duplicate entry/i, "Запись с такими данными уже существует"],
];

const DB_ERROR_MAP = {
  ER_NO_REFERENCED_ROW_2: {
    status: 400,
    message:
      "Указана ссылка на несуществующую запись в справочнике (проверьте выбранную машину, водителя, клиента или бак)",
  },
  ER_NO_REFERENCED_ROW: {
    status: 400,
    message:
      "Указана ссылка на несуществующую запись в справочнике (проверьте выбранную машину, водителя, клиента или бак)",
  },
  ER_ROW_IS_REFERENCED_2: {
    status: 409,
    message:
      "Невозможно удалить запись: она используется в других документах или справочниках",
  },
  ER_ROW_IS_REFERENCED: {
    status: 409,
    message:
      "Невозможно удалить запись: она используется в других документах или справочниках",
  },
  ER_DATA_TOO_LONG: {
    status: 400,
    message: "Превышена максимально допустимая длина одного из полей",
  },
  ER_BAD_NULL_ERROR: {
    status: 400,
    message: "Не заполнено одно из обязательных полей документа",
  },
  ER_TRUNCATED_WRONG_VALUE: {
    status: 400,
    message:
      "Некорректный формат данных в одном из полей (проверьте дату, время или числа)",
  },
  ER_TRUNCATED_WRONG_VALUE_FOR_FIELD: {
    status: 400,
    message:
      "Некорректный формат данных в одном из полей (проверьте дату, время или числа)",
  },
  ER_WRONG_VALUE_FOR_TYPE: {
    status: 400,
    message:
      "Некорректный формат данных в одном из полей (проверьте дату, время или числа)",
  },
  ER_NO_SUCH_TABLE: {
    status: 500,
    message:
      "Ошибка структуры базы данных (возможно, не выполнены миграции). Передайте эту ошибку разработчику",
  },
  ER_BAD_FIELD_ERROR: {
    status: 500,
    message:
      "Ошибка структуры базы данных (возможно, не выполнены миграции). Передайте эту ошибку разработчику",
  },
  ECONNREFUSED: {
    status: 503,
    message:
      "Нет связи с базой данных. Повторите попытку чуть позже или обратитесь к администратору",
  },
  ETIMEDOUT: {
    status: 503,
    message:
      "Нет связи с базой данных. Повторите попытку чуть позже или обратитесь к администратору",
  },
  PROTOCOL_CONNECTION_LOST: {
    status: 503,
    message:
      "Нет связи с базой данных. Повторите попытку чуть позже или обратитесь к администратору",
  },
};

function translateKnownRawMessage(rawMessage) {
  const msg = String(rawMessage || "").trim();
  if (!msg) return null;

  for (const [pattern, translation] of RAW_MESSAGE_TRANSLATIONS) {
    if (pattern.test(msg)) return translation;
  }
  return null;
}

function formatDuplicateEntryError(error, fieldLabels) {
  const matchKey = error.sqlMessage?.match(/for key '([^']+)'/);
  const rawKey = matchKey ? matchKey[1].split(".").pop() : null;
  const fieldName = rawKey && fieldLabels[rawKey] ? fieldLabels[rawKey] : null;

  return {
    status: 409,
    code: error.code,
    message: fieldName
      ? `Запись с таким значением в поле «${fieldName}» уже существует`
      : "Такая запись уже существует в базе данных (дубликат уникального поля)",
  };
}

/**
 * Преобразует системные ошибки MySQL в понятные сообщения для пользователя на русском языке
 */
function formatDbError(error, fieldLabels = {}) {
  if (!error) {
    return {
      status: 500,
      code: "UNKNOWN_ERROR",
      message: "Неизвестная ошибка сервера",
    };
  }

  if (error.code === "ER_DUP_ENTRY") {
    return formatDuplicateEntryError(error, fieldLabels);
  }

  const mapped = error.code ? DB_ERROR_MAP[error.code] : null;
  if (mapped) {
    return { status: mapped.status, code: error.code, message: mapped.message };
  }

  if (error.statusCode) {
    return {
      status: error.statusCode,
      code: error.code || "APP_ERROR",
      message:
        translateKnownRawMessage(error.message) ||
        error.message ||
        "Ошибка выполнения операции",
    };
  }

  const rawMsg = error.message || "";
  const translated = translateKnownRawMessage(rawMsg);
  const hasCyrillic = /[а-яё]/i.test(rawMsg);

  return {
    status: 500,
    code: error.code || "INTERNAL_ERROR",
    message:
      translated ||
      (hasCyrillic ? rawMsg : "Внутренняя ошибка сервера при обработке запроса"),
  };
}

/**
 * Формирует единый JSON-ответ об ошибке на русском языке с диагностикой для разработчика
 */
function buildErrorResponse(error, options = {}) {
  const {
    where = "server",
    endpoint = null,
    defaultStatus = null,
    fieldLabels = {},
  } = options;

  const formatted = formatDbError(error, fieldLabels);
  const shouldUseDefaultStatus =
    !error?.statusCode && formatted.status === 500 && !error?.code && Boolean(defaultStatus);
  const status = shouldUseDefaultStatus ? defaultStatus : formatted.status;
  const rawTech = error?.sqlMessage || error?.message || (error ? String(error) : "");
  const technicalMessage = rawTech && rawTech !== formatted.message ? rawTech : null;

  return {
    status,
    body: {
      error: formatted.message,
      code: formatted.code,
      details: {
        where,
        ...(endpoint ? { endpoint } : {}),
        status,
        ...(technicalMessage ? { technicalMessage } : {}),
        timestamp: getMskTimestamp(),
      },
    },
  };
}

module.exports = { formatDbError, buildErrorResponse };
