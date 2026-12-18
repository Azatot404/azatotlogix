"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  IconButton,
  InputAdornment,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Snackbar,
  Tab,
  Tabs,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import AdminPanelSettingsIcon from "@mui/icons-material/AdminPanelSettings";
import PersonAddIcon from "@mui/icons-material/PersonAdd";
import DeleteIcon from "@mui/icons-material/Delete";
import RefreshIcon from "@mui/icons-material/Refresh";
import HistoryIcon from "@mui/icons-material/History";
import LoginIcon from "@mui/icons-material/Login";
import LogoutIcon from "@mui/icons-material/Logout";
import AssignmentIcon from "@mui/icons-material/Assignment";
import VisibilityIcon from "@mui/icons-material/Visibility";
import RestoreFromTrashIcon from "@mui/icons-material/RestoreFromTrash";
import SearchIcon from "@mui/icons-material/Search";
import ClearIcon from "@mui/icons-material/Clear";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useAuth } from "@/context/AuthContext";
import {
  createUserRequest,
  deleteUserRequest,
  fetchRoles,
  fetchUserAuthLogs,
  fetchUsers,
  updateUserRoleRequest,
  type AdminUserItem,
  type AuthLogEventType,
  type RoleItem,
  type UserAuthLogItem,
} from "@/services/usersApi";
import {
  fetchWaybillAuditLogs,
  restoreWaybillFromAuditLog,
  type WaybillAuditAction,
  type WaybillAuditLogItem,
} from "@/app/waybills/waybillsApi";

function formatAuthLogDateTime(raw: string): string {
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw || "—";
  return date.toLocaleString("ru-RU", {
    timeZone: "Europe/Moscow",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function AdminUsersContent() {
  const { user: currentUser, isAdmin, loading: authLoading } = useAuth();

  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [roles, setRoles] = useState<RoleItem[]>([
    { id: "role-user", name: "user" },
    { id: "role-admin", name: "admin" },
  ]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Диалог создания пользователя
  const [openCreate, setOpenCreate] = useState<boolean>(false);
  const [name, setName] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [role, setRole] = useState<string>("user");
  const [creating, setCreating] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Состояние действий со строками
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Вкладки и журнал входов/выходов + история путевых листов
  const [activeTab, setActiveTab] = useState<"users" | "logs" | "waybillLogs">(
    "users",
  );
  const [authLogs, setAuthLogs] = useState<UserAuthLogItem[]>([]);
  const [logsLoading, setLogsLoading] = useState<boolean>(false);
  const [logsError, setLogsError] = useState<string | null>(null);
  const [logUserFilter, setLogUserFilter] = useState<string>("");
  const [logEventFilter, setLogEventFilter] = useState<AuthLogEventType | "">("");

  const [waybillLogs, setWaybillLogs] = useState<WaybillAuditLogItem[]>([]);
  const [waybillLogsLoading, setWaybillLogsLoading] = useState<boolean>(false);
  const [waybillLogsError, setWaybillLogsError] = useState<string | null>(null);
  const [wbUserFilter, setWbUserFilter] = useState<string>("");
  const [wbActionFilter, setWbActionFilter] = useState<WaybillAuditAction | "">(
    "",
  );
  const [wbSearch, setWbSearch] = useState<string>("");
  const [restoringLogId, setRestoringLogId] = useState<string | null>(null);
  const [selectedWaybillLog, setSelectedWaybillLog] =
    useState<WaybillAuditLogItem | null>(null);

  const loadWaybillLogs = useCallback(
    async (
      userFilter: string,
      actionFilter: WaybillAuditAction | "",
      searchFilter = "",
    ) => {
      setWaybillLogsLoading(true);
      setWaybillLogsError(null);
      try {
        const list = await fetchWaybillAuditLogs({
          actorUserId: userFilter || undefined,
          action: actionFilter || undefined,
          search: searchFilter.trim() || undefined,
          limit: 200,
        });
        setWaybillLogs(list);
      } catch (err: unknown) {
        setWaybillLogsError(
          err instanceof Error
            ? err.message
            : "Ошибка загрузки журнала путевых листов",
        );
      } finally {
        setWaybillLogsLoading(false);
      }
    },
    [],
  );

  async function handleRestoreWaybill(log: WaybillAuditLogItem) {
    const label = log.waybillNumber ? `№ ${log.waybillNumber}` : "";
    if (!window.confirm(`Восстановить удалённый путевой лист ${label}?`)) {
      return;
    }
    setRestoringLogId(log.id);
    setWaybillLogsError(null);
    try {
      const restored = await restoreWaybillFromAuditLog(log.id);
      setToast(
        `Путевой лист № ${restored.waybillNumber || log.waybillNumber || ""} восстановлен`,
      );
      await loadWaybillLogs(wbUserFilter, wbActionFilter, wbSearch);
    } catch (err: unknown) {
      setWaybillLogsError(
        err instanceof Error
          ? err.message
          : "Не удалось восстановить путевой лист",
      );
    } finally {
      setRestoringLogId(null);
    }
  }

  const loadAuthLogs = useCallback(
    async (userFilter: string, eventFilter: AuthLogEventType | "") => {
      setLogsLoading(true);
      setLogsError(null);
      try {
        const list = await fetchUserAuthLogs({
          userId: userFilter || undefined,
          eventType: eventFilter || undefined,
          limit: 200,
        });
        setAuthLogs(list);
      } catch (err: unknown) {
        setLogsError(
          err instanceof Error ? err.message : "Ошибка загрузки журнала входов",
        );
      } finally {
        setLogsLoading(false);
      }
    },
    [],
  );

  const loadUsersAndRoles = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [usersList, rolesList] = await Promise.all([
        fetchUsers(),
        fetchRoles(),
      ]);
      setUsers(usersList);
      setRoles(rolesList);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Ошибка загрузки пользователей",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !isAdmin) {
      return;
    }
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      void loadUsersAndRoles();
      void loadAuthLogs("", "");
      void loadWaybillLogs("", "");
    });
    return () => {
      active = false;
    };
  }, [authLoading, isAdmin, loadUsersAndRoles, loadAuthLogs, loadWaybillLogs]);

  function handleOpenCreate() {
    setFormError(null);
    setName("");
    setEmail("");
    setPassword("");
    setRole("user");
    setOpenCreate(true);
  }

  function handleCloseCreate() {
    if (creating) return;
    setOpenCreate(false);
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedName || !trimmedEmail || !password) {
      setFormError("Заполните имя, email и пароль");
      return;
    }
    if (password.length < 6) {
      setFormError("Пароль должен содержать минимум 6 символов");
      return;
    }

    setCreating(true);
    try {
      const created = await createUserRequest({
        name: trimmedName,
        email: trimmedEmail,
        password,
        role,
      });
      setUsers((prev) => [created, ...prev]);
      setOpenCreate(false);
      setToast(`Пользователь ${created.email} создан`);
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : "Не удалось создать пользователя",
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleRoleChange(targetUser: AdminUserItem, nextRole: string) {
    if (targetUser.role === nextRole) return;
    setBusyUserId(targetUser.id);
    setError(null);
    try {
      const updated = await updateUserRoleRequest(targetUser.id, nextRole);
      setUsers((prev) =>
        prev.map((item) => (item.id === targetUser.id ? updated : item)),
      );
      setToast(
        `Роль пользователя ${targetUser.email} изменена на "${nextRole}"`,
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Не удалось обновить роль");
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleDeleteUser(targetUser: AdminUserItem) {
    if (targetUser.id === currentUser?.id) {
      setError("Нельзя удалить собственный аккаунт администратора");
      return;
    }
    setBusyUserId(targetUser.id);
    setError(null);
    try {
      await deleteUserRequest(targetUser.id);
      setUsers((prev) => prev.filter((item) => item.id !== targetUser.id));
      setToast(`Пользователь ${targetUser.email} удалён`);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Не удалось удалить пользователя",
      );
    } finally {
      setBusyUserId(null);
    }
  }

  return (
    <Container maxWidth="lg" sx={{ py: 6 }}>
      {/* Шапка админской панели */}
      <Box
        sx={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 2,
          mb: 4,
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
          <AdminPanelSettingsIcon color="secondary" sx={{ fontSize: 38 }} />
          <Box>
            <Typography variant="h4" component="h1" sx={{ fontWeight: "bold" }}>
              Администрирование пользователей
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Создание учётных записей, управление ролями (admin / user) и
              доступ к системе
            </Typography>
          </Box>
        </Box>

        <Box sx={{ display: "flex", gap: 1.5 }}>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={() => {
              void loadUsersAndRoles();
              void loadAuthLogs(logUserFilter, logEventFilter);
              void loadWaybillLogs(wbUserFilter, wbActionFilter, wbSearch);
            }}
            disabled={loading || logsLoading || waybillLogsLoading}
          >
            Обновить
          </Button>
          <Button
            variant="contained"
            startIcon={<PersonAddIcon />}
            onClick={handleOpenCreate}
          >
            Добавить пользователя
          </Button>
        </Box>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Box sx={{ borderBottom: 1, borderColor: "divider", mb: 3 }}>
        <Tabs
          value={activeTab}
          onChange={(_, val: "users" | "logs" | "waybillLogs") =>
            setActiveTab(val)
          }
        >
          <Tab
            value="users"
            label={`Пользователи (${users.length})`}
            sx={{ textTransform: "none", fontWeight: 600 }}
          />
          <Tab
            value="logs"
            icon={<HistoryIcon fontSize="small" />}
            iconPosition="start"
            label={`Входы и выходы (${authLogs.length})`}
            sx={{ textTransform: "none", fontWeight: 600 }}
          />
          <Tab
            value="waybillLogs"
            icon={<AssignmentIcon fontSize="small" />}
            iconPosition="start"
            label={`История путевых листов (${waybillLogs.length})`}
            sx={{ textTransform: "none", fontWeight: 600 }}
          />
        </Tabs>
      </Box>

      {activeTab === "users" && (
        <Card elevation={2}>
          <CardContent>
            <Box
              sx={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                mb: 2.5,
              }}
            >
              <Typography variant="h6" component="h2">
                Пользователи ({users.length})
              </Typography>
            </Box>

          {loading ? (
            <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
              <CircularProgress />
            </Box>
          ) : users.length === 0 ? (
            <Typography color="text.secondary">
              Пользователи не найдены.
            </Typography>
          ) : (
            <TableContainer component={Paper} variant="outlined">
              <Table>
                <TableHead sx={{ bgcolor: "grey.100" }}>
                  <TableRow>
                    <TableCell sx={{ fontWeight: "bold" }}>Имя</TableCell>
                    <TableCell sx={{ fontWeight: "bold" }}>Email</TableCell>
                    <TableCell sx={{ fontWeight: "bold" }}>Роль</TableCell>
                    <TableCell sx={{ fontWeight: "bold" }}>Создан</TableCell>
                    <TableCell align="right" sx={{ fontWeight: "bold" }}>
                      Действия
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {users.map((u) => {
                    const isSelf = u.id === currentUser?.id;
                    const isRowBusy = busyUserId === u.id;

                    return (
                      <TableRow key={u.id} hover>
                        <TableCell sx={{ fontWeight: 500 }}>
                          {u.name}{" "}
                          {isSelf && (
                            <Chip
                              label="Вы"
                              size="small"
                              variant="outlined"
                              sx={{ ml: 1 }}
                            />
                          )}
                        </TableCell>
                        <TableCell sx={{ fontFamily: "monospace" }}>
                          {u.email}
                        </TableCell>
                        <TableCell>
                          <FormControl size="small" sx={{ minWidth: 130 }}>
                            <Select
                              value={u.role}
                              disabled={isRowBusy || isSelf}
                              onChange={(e) =>
                                handleRoleChange(u, String(e.target.value))
                              }
                            >
                              {roles.map((r) => (
                                <MenuItem key={r.id || r.name} value={r.name}>
                                  {r.name}
                                </MenuItem>
                              ))}
                            </Select>
                          </FormControl>
                        </TableCell>
                        <TableCell>
                          {u.created_at
                            ? new Date(u.created_at).toLocaleDateString("ru-RU")
                            : "—"}
                        </TableCell>
                        <TableCell align="right">
                          <Tooltip
                            title={
                              isSelf
                                ? "Нельзя удалить свой аккаунт"
                                : "Удалить пользователя"
                            }
                          >
                            <span>
                              <IconButton
                                color="error"
                                size="small"
                                disabled={isRowBusy || isSelf}
                                onClick={() => handleDeleteUser(u)}
                              >
                                <DeleteIcon fontSize="small" />
                              </IconButton>
                            </span>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>
      )}
      {activeTab === "logs" && (
        <Card elevation={2}>
          <CardContent>
            <Box
              sx={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 2,
                mb: 2.5,
              }}
            >
              <Typography variant="h6" component="h2">
                Журнал входов и выходов
              </Typography>

              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.5 }}>
                <FormControl size="small" sx={{ minWidth: 220 }}>
                  <InputLabel id="log-user-filter-label">Пользователь</InputLabel>
                  <Select
                    labelId="log-user-filter-label"
                    label="Пользователь"
                    value={logUserFilter}
                    onChange={(e) => {
                      const nextUser = String(e.target.value);
                      setLogUserFilter(nextUser);
                      void loadAuthLogs(nextUser, logEventFilter);
                    }}
                  >
                    <MenuItem value="">Все пользователи</MenuItem>
                    {users.map((u) => (
                      <MenuItem key={u.id} value={u.id}>
                        {u.name} ({u.email})
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>

                <FormControl size="small" sx={{ minWidth: 160 }}>
                  <InputLabel id="log-event-filter-label">Событие</InputLabel>
                  <Select
                    labelId="log-event-filter-label"
                    label="Событие"
                    value={logEventFilter}
                    onChange={(e) => {
                      const nextEvent = String(
                        e.target.value,
                      ) as AuthLogEventType | "";
                      setLogEventFilter(nextEvent);
                      void loadAuthLogs(logUserFilter, nextEvent);
                    }}
                  >
                    <MenuItem value="">Все события</MenuItem>
                    <MenuItem value="LOGIN">Вход</MenuItem>
                    <MenuItem value="LOGOUT">Выход</MenuItem>
                  </Select>
                </FormControl>
              </Box>
            </Box>

            {logsError && (
              <Alert
                severity="error"
                sx={{ mb: 2 }}
                onClose={() => setLogsError(null)}
              >
                {logsError}
              </Alert>
            )}

            {logsLoading ? (
              <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
                <CircularProgress />
              </Box>
            ) : authLogs.length === 0 ? (
              <Typography color="text.secondary">
                Записей о входах и выходах пока нет.
              </Typography>
            ) : (
              <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                  <TableHead sx={{ bgcolor: "grey.100" }}>
                    <TableRow>
                      <TableCell sx={{ fontWeight: "bold" }}>
                        Дата и время (МСК)
                      </TableCell>
                      <TableCell sx={{ fontWeight: "bold" }}>
                        Пользователь
                      </TableCell>
                      <TableCell sx={{ fontWeight: "bold" }}>Email</TableCell>
                      <TableCell sx={{ fontWeight: "bold" }}>Событие</TableCell>
                      <TableCell sx={{ fontWeight: "bold" }}>IP-адрес</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {authLogs.map((log) => {
                      const isLogin = log.eventType === "LOGIN";
                      return (
                        <TableRow key={log.id} hover>
                          <TableCell sx={{ whiteSpace: "nowrap" }}>
                            {formatAuthLogDateTime(log.createdAt)}
                          </TableCell>
                          <TableCell sx={{ fontWeight: 500 }}>
                            {log.userName || "—"}
                          </TableCell>
                          <TableCell sx={{ fontFamily: "monospace" }}>
                            {log.userEmail}
                          </TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              icon={
                                isLogin ? (
                                  <LoginIcon fontSize="small" />
                                ) : (
                                  <LogoutIcon fontSize="small" />
                                )
                              }
                              label={isLogin ? "Вход" : "Выход"}
                              color={isLogin ? "success" : "default"}
                              variant={isLogin ? "filled" : "outlined"}
                            />
                          </TableCell>
                          <TableCell sx={{ fontFamily: "monospace" }}>
                            {log.ipAddress || "—"}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>
      )}
      {activeTab === "waybillLogs" && (
        <Card elevation={2}>
          <CardContent>
            <Box
              sx={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 2,
                mb: 2.5,
              }}
            >
              <Typography variant="h6" component="h2">
                История изменений путевых листов
              </Typography>

              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.5 }}>
                <TextField
                  size="small"
                  placeholder="Поиск по № путевого листа..."
                  value={wbSearch}
                  onChange={(e) => {
                    const nextSearch = e.target.value;
                    setWbSearch(nextSearch);
                    void loadWaybillLogs(
                      wbUserFilter,
                      wbActionFilter,
                      nextSearch,
                    );
                  }}
                  sx={{ minWidth: 230 }}
                  slotProps={{
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">
                          <SearchIcon fontSize="small" color="action" />
                        </InputAdornment>
                      ),
                      endAdornment: wbSearch ? (
                        <InputAdornment position="end">
                          <IconButton
                            size="small"
                            aria-label="Очистить поиск"
                            onClick={() => {
                              setWbSearch("");
                              void loadWaybillLogs(
                                wbUserFilter,
                                wbActionFilter,
                                "",
                              );
                            }}
                          >
                            <ClearIcon fontSize="small" />
                          </IconButton>
                        </InputAdornment>
                      ) : null,
                    },
                  }}
                />

                <FormControl size="small" sx={{ minWidth: 220 }}>
                  <InputLabel id="wb-user-filter-label">Пользователь</InputLabel>
                  <Select
                    labelId="wb-user-filter-label"
                    label="Пользователь"
                    value={wbUserFilter}
                    onChange={(e) => {
                      const nextUser = String(e.target.value);
                      setWbUserFilter(nextUser);
                      void loadWaybillLogs(nextUser, wbActionFilter, wbSearch);
                    }}
                  >
                    <MenuItem value="">Все пользователи</MenuItem>
                    {users.map((u) => (
                      <MenuItem key={u.id} value={u.id}>
                        {u.name} ({u.email})
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>

                <FormControl size="small" sx={{ minWidth: 190 }}>
                  <InputLabel id="wb-action-filter-label">Действие</InputLabel>
                  <Select
                    labelId="wb-action-filter-label"
                    label="Действие"
                    value={wbActionFilter}
                    onChange={(e) => {
                      const nextAction = String(
                        e.target.value,
                      ) as WaybillAuditAction | "";
                      setWbActionFilter(nextAction);
                      void loadWaybillLogs(wbUserFilter, nextAction, wbSearch);
                    }}
                  >
                    <MenuItem value="">Все действия</MenuItem>
                    <MenuItem value="CREATE">Создание</MenuItem>
                    <MenuItem value="UPDATE">Изменение</MenuItem>
                    <MenuItem value="DELETE">Удаление</MenuItem>
                    <MenuItem value="RESTORE">Восстановление</MenuItem>
                    <MenuItem value="ADD_REFUELING">Добавлена заправка</MenuItem>
                    <MenuItem value="DELETE_REFUELING">Удалена заправка</MenuItem>
                  </Select>
                </FormControl>
              </Box>
            </Box>

            {waybillLogsError && (
              <Alert
                severity="error"
                sx={{ mb: 2 }}
                onClose={() => setWaybillLogsError(null)}
              >
                {waybillLogsError}
              </Alert>
            )}

            {waybillLogsLoading ? (
              <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
                <CircularProgress />
              </Box>
            ) : waybillLogs.length === 0 ? (
              <Typography color="text.secondary">
                Записей об изменениях путевых листов пока нет.
              </Typography>
            ) : (
              <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                  <TableHead sx={{ bgcolor: "grey.100" }}>
                    <TableRow>
                      <TableCell sx={{ fontWeight: "bold" }}>
                        Дата и время (МСК)
                      </TableCell>
                      <TableCell sx={{ fontWeight: "bold" }}>ПЛ №</TableCell>
                      <TableCell sx={{ fontWeight: "bold" }}>
                        Пользователь
                      </TableCell>
                      <TableCell sx={{ fontWeight: "bold" }}>Действие</TableCell>
                      <TableCell sx={{ fontWeight: "bold" }}>
                        Что изменилось
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: "bold" }}>
                        Детали
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {waybillLogs.map((log) => {
                      const actionLabels: Record<
                        WaybillAuditAction,
                        { label: string; color: "success" | "primary" | "error" | "info" | "warning" | "secondary" }
                      > = {
                        CREATE: { label: "Создание", color: "success" },
                        UPDATE: { label: "Изменение", color: "primary" },
                        DELETE: { label: "Удаление", color: "error" },
                        RESTORE: { label: "Восстановление", color: "secondary" },
                        ADD_REFUELING: { label: "Заправка +", color: "info" },
                        DELETE_REFUELING: { label: "Заправка −", color: "warning" },
                      };
                      const meta = actionLabels[log.action] || {
                        label: log.action,
                        color: "primary" as const,
                      };

                      return (
                        <TableRow key={log.id} hover>
                          <TableCell sx={{ whiteSpace: "nowrap" }}>
                            {formatAuthLogDateTime(log.createdAt)}
                          </TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>
                            {log.waybillNumber || "—"}
                          </TableCell>
                          <TableCell>
                            {log.actorName || log.actorEmail || "—"}
                          </TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              label={meta.label}
                              color={meta.color}
                            />
                          </TableCell>
                          <TableCell>{log.summary || "—"}</TableCell>
                          <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                            {log.canRestore && (
                              <Tooltip title="Восстановить путевой лист">
                                <span>
                                  <Button
                                    size="small"
                                    variant="outlined"
                                    color="secondary"
                                    startIcon={<RestoreFromTrashIcon fontSize="small" />}
                                    disabled={restoringLogId === log.id}
                                    onClick={() => void handleRestoreWaybill(log)}
                                    sx={{ mr: 1, textTransform: "none" }}
                                  >
                                    {restoringLogId === log.id
                                      ? "Восстановление..."
                                      : "Восстановить"}
                                  </Button>
                                </span>
                              </Tooltip>
                            )}
                            {log.changes.length > 0 && (
                              <Tooltip title="Подробно: было / стало">
                                <IconButton
                                  size="small"
                                  onClick={() => setSelectedWaybillLog(log)}
                                >
                                  <VisibilityIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>
      )}

      {/* Модальное окно деталей изменения путевого листа */}
      <Dialog
        open={Boolean(selectedWaybillLog)}
        onClose={() => setSelectedWaybillLog(null)}
        fullWidth
        maxWidth="md"
      >
        <DialogTitle sx={{ fontWeight: "bold" }}>
          Изменения по ПЛ № {selectedWaybillLog?.waybillNumber || "—"}
        </DialogTitle>
        <DialogContent dividers>
          {selectedWaybillLog && (
            <>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {formatAuthLogDateTime(selectedWaybillLog.createdAt)} МСК ·{" "}
                {selectedWaybillLog.actorName ||
                  selectedWaybillLog.actorEmail ||
                  "Система"}
              </Typography>
              <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                  <TableHead sx={{ bgcolor: "grey.50" }}>
                    <TableRow>
                      <TableCell sx={{ fontWeight: "bold" }}>Поле</TableCell>
                      <TableCell sx={{ fontWeight: "bold" }}>Было</TableCell>
                      <TableCell sx={{ fontWeight: "bold" }}>Стало</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {selectedWaybillLog.changes.map((chg) => (
                      <TableRow key={`${selectedWaybillLog.id}-${chg.field}`}>
                        <TableCell sx={{ fontWeight: 500 }}>
                          {chg.label}
                        </TableCell>
                        <TableCell sx={{ color: "text.secondary" }}>
                          {chg.before ?? "—"}
                        </TableCell>
                        <TableCell>{chg.after ?? "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSelectedWaybillLog(null)}>Закрыть</Button>
        </DialogActions>
      </Dialog>

      {/* Модальное окно создания нового пользователя */}
      <Dialog
        open={openCreate}
        onClose={handleCloseCreate}
        fullWidth
        maxWidth="xs"
      >
        <Box component="form" onSubmit={handleCreateSubmit} noValidate>
          <DialogTitle sx={{ fontWeight: "bold" }}>
            Новый пользователь
          </DialogTitle>
          <DialogContent dividers>
            {formError && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {formError}
              </Alert>
            )}

            <TextField
              label="Имя"
              fullWidth
              required
              autoFocus
              margin="normal"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <TextField
              label="Email"
              type="email"
              fullWidth
              required
              margin="normal"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <TextField
              label="Пароль"
              type="password"
              fullWidth
              required
              margin="normal"
              helperText="Минимум 6 символов"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <FormControl fullWidth margin="normal">
              <InputLabel id="new-user-role-label">Роль</InputLabel>
              <Select
                labelId="new-user-role-label"
                label="Роль"
                value={role}
                onChange={(e) => setRole(String(e.target.value))}
              >
                {roles.map((r) => (
                  <MenuItem key={r.id || r.name} value={r.name}>
                    {r.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={handleCloseCreate} disabled={creating}>
              Отмена
            </Button>
            <Button type="submit" variant="contained" disabled={creating}>
              {creating ? "Создаём..." : "Создать"}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={3500}
        onClose={() => setToast(null)}
        message={toast || ""}
      />
    </Container>
  );
}

export default function AdminUsersPage() {
  return (
    <ProtectedRoute allowedRoles={["admin"]}>
      <AdminUsersContent />
    </ProtectedRoute>
  );
}
