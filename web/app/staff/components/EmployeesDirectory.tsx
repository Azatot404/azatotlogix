"use client";

import {
  Card,
  CardContent,
  Box,
  Typography,
  TextField,
  InputAdornment,
  MenuItem,
  Chip,
  Stack,
  IconButton,
  Tooltip,
  Button,
  TableContainer,
  Paper,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
} from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import FilterListIcon from "@mui/icons-material/FilterList";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import CardMembershipIcon from "@mui/icons-material/CardMembership";
import ClearIcon from "@mui/icons-material/Clear";
import { Employee, Position } from "../staffApi";
import { formatFullName, getEmployeePositions } from "./staffUtils";

interface EmployeesDirectoryProps {
  employees: Employee[];
  totalCount: number;
  positions: Position[];
  lastNameSearch: string;
  onLastNameSearchChange: (val: string) => void;
  selectedPositionId: string;
  onPositionFilterChange: (positionId: string) => void;
  onEditEmployee: (employee: Employee) => void;
  onDeleteEmployee: (id: string) => void;
  onOpenLicenseModal: (employee: Employee) => void;
}

export function EmployeesDirectory({
  employees,
  totalCount,
  positions,
  lastNameSearch,
  onLastNameSearchChange,
  selectedPositionId,
  onPositionFilterChange,
  onEditEmployee,
  onDeleteEmployee,
  onOpenLicenseModal,
}: EmployeesDirectoryProps) {
  const hasActiveFilters =
    Boolean(lastNameSearch.trim()) || selectedPositionId !== "ALL";

  const handleResetFilters = () => {
    onLastNameSearchChange("");
    onPositionFilterChange("ALL");
  };

  return (
    <Card variant="outlined" sx={{ borderRadius: 3, width: "100%" }}>
      <CardContent sx={{ p: { xs: 1.5, sm: 2.5, md: 3 } }}>
        {/* Заголовок и счётчик */}
        <Box
          sx={{
            display: "flex",
            flexDirection: { xs: "column", sm: "row" },
            justifyContent: "space-between",
            alignItems: { xs: "flex-start", sm: "center" },
            gap: 1.5,
            mb: 2.5,
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="h6" component="h2" sx={{ fontWeight: 700 }}>
              Список сотрудников ({employees.length}
              {employees.length !== totalCount ? ` из ${totalCount}` : ""})
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Поиск по фамилии и фильтрация по специальности / должности
            </Typography>
          </Box>

          {hasActiveFilters && (
            <Button
              size="small"
              startIcon={<ClearIcon />}
              onClick={handleResetFilters}
              sx={{ textTransform: "none", flexShrink: 0 }}
            >
              Сбросить фильтры
            </Button>
          )}
        </Box>

        {/* Панель поиска по фамилии и фильтра по специальности */}
        <Box
          sx={{
            display: "flex",
            flexDirection: { xs: "column", md: "row" },
            gap: 2,
            mb: 2,
          }}
        >
          <TextField
            size="small"
            fullWidth
            label="Поиск по фамилии"
            placeholder="Введите фамилию сотрудника..."
            value={lastNameSearch}
            onChange={(e) => onLastNameSearchChange(e.target.value)}
            sx={{ flexGrow: 1 }}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" color="action" />
                  </InputAdornment>
                ),
                endAdornment: lastNameSearch ? (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      onClick={() => onLastNameSearchChange("")}
                    >
                      <ClearIcon fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ) : null,
              },
            }}
          />

          <TextField
            select
            size="small"
            fullWidth
            label="Специальность / Должность"
            value={selectedPositionId}
            onChange={(e) => onPositionFilterChange(e.target.value)}
            sx={{ width: { xs: "100%", md: 300 }, flexShrink: 0 }}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <FilterListIcon fontSize="small" color="action" />
                  </InputAdornment>
                ),
              },
            }}
          >
            <MenuItem value="ALL">Все должности</MenuItem>
            <MenuItem value="NONE">Без должности</MenuItem>
            {positions.map((pos) => (
              <MenuItem key={pos.id} value={pos.id}>
                {pos.title}
              </MenuItem>
            ))}
          </TextField>
        </Box>

        {/* Быстрые чипы-фильтры по специальностям */}
        {positions.length > 0 && (
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 0.75,
              flexWrap: "wrap",
              mb: 3,
            }}
          >
            <Chip
              label="Все"
              size="small"
              clickable
              color={selectedPositionId === "ALL" ? "primary" : "default"}
              variant={selectedPositionId === "ALL" ? "filled" : "outlined"}
              onClick={() => onPositionFilterChange("ALL")}
            />
            {positions.map((pos) => {
              const active = selectedPositionId === pos.id;
              return (
                <Chip
                  key={pos.id}
                  label={pos.title}
                  size="small"
                  clickable
                  color={active ? "primary" : "default"}
                  variant={active ? "filled" : "outlined"}
                  onClick={() =>
                    onPositionFilterChange(active ? "ALL" : pos.id)
                  }
                />
              );
            })}
            <Chip
              label="Без должности"
              size="small"
              clickable
              color={selectedPositionId === "NONE" ? "primary" : "default"}
              variant={selectedPositionId === "NONE" ? "filled" : "outlined"}
              onClick={() =>
                onPositionFilterChange(
                  selectedPositionId === "NONE" ? "ALL" : "NONE",
                )
              }
            />
          </Box>
        )}

        {employees.length === 0 ? (
          <Box
            sx={{
              textAlign: "center",
              py: 6,
              px: 2,
              border: "1px dashed",
              borderColor: "divider",
              borderRadius: 2.5,
            }}
          >
            <Typography variant="subtitle1" color="text.secondary" gutterBottom>
              {hasActiveFilters
                ? "Сотрудники по выбранным фильтрам не найдены"
                : "Пока нет добавленных сотрудников в базе данных"}
            </Typography>
            {hasActiveFilters && (
              <Button
                variant="outlined"
                size="small"
                onClick={handleResetFilters}
                sx={{ mt: 1, textTransform: "none" }}
              >
                Показать всех сотрудников
              </Button>
            )}
          </Box>
        ) : (
          <>
            {/* Адаптивная сетка карточек для Android / мобильных / узких экранов */}
            <Box
              sx={{
                display: { xs: "grid", md: "none" },
                gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)" },
                gap: 1.5,
              }}
            >
              {employees.map((emp) => {
                const empPositions = getEmployeePositions(emp);

                return (
                  <Card
                    key={emp.id}
                    variant="outlined"
                    sx={{
                      p: 1.75,
                      borderRadius: 2.5,
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "space-between",
                    }}
                  >
                    <Stack spacing={1.25}>
                      <Box
                        sx={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "flex-start",
                          gap: 1,
                        }}
                      >
                        <Box sx={{ minWidth: 0 }}>
                          <Typography
                            variant="subtitle1"
                            sx={{ fontWeight: 700, wordBreak: "break-word" }}
                          >
                            {formatFullName(emp)}
                          </Typography>
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{
                              fontFamily: "monospace",
                              display: "block",
                              wordBreak: "break-word",
                            }}
                          >
                            Таб. №: {emp.tabNumber || "—"} · СНИЛС:{" "}
                            {emp.snils || "—"}
                          </Typography>
                        </Box>
                        <Stack
                          direction="row"
                          spacing={0.5}
                          sx={{ flexShrink: 0 }}
                        >
                          <IconButton
                            size="small"
                            color="primary"
                            onClick={() => onEditEmployee(emp)}
                            title="Редактировать сотрудника"
                          >
                            <EditIcon fontSize="small" />
                          </IconButton>
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => onDeleteEmployee(emp.id)}
                            title="Удалить сотрудника"
                          >
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </Stack>
                      </Box>

                      <Box>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ display: "block", mb: 0.5 }}
                        >
                          Должности:
                        </Typography>
                        {empPositions.length > 0 ? (
                          <Box
                            sx={{ display: "flex", gap: 0.5, flexWrap: "wrap" }}
                          >
                            {empPositions.map((pos) => (
                              <Chip
                                key={pos.id}
                                label={pos.title}
                                size="small"
                                color={pos.isPrimary ? "primary" : "default"}
                                variant={pos.isPrimary ? "filled" : "outlined"}
                              />
                            ))}
                          </Box>
                        ) : (
                          <Typography variant="body2" color="text.secondary">
                            —
                          </Typography>
                        )}
                      </Box>

                      <Box>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ display: "block" }}
                        >
                          Контакты:
                        </Typography>
                        <Typography
                          variant="body2"
                          sx={{ wordBreak: "break-word" }}
                        >
                          {emp.phone || "—"}
                        </Typography>
                        {emp.email && (
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: "block", wordBreak: "break-all" }}
                          >
                            {emp.email}
                          </Typography>
                        )}
                      </Box>

                      <Box>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ display: "block" }}
                        >
                          Удостоверение и категории:
                        </Typography>
                        {emp.license ? (
                          <Box sx={{ mt: 0.5 }}>
                            <Typography
                              variant="body2"
                              sx={{ fontFamily: "monospace", fontWeight: 600 }}
                            >
                              {emp.license.number}
                            </Typography>
                            {(emp.license.issueDate ||
                              emp.license.expiryDate) && (
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                sx={{ display: "block" }}
                              >
                                {emp.license.issueDate
                                  ? `выд. ${emp.license.issueDate.slice(0, 10)}`
                                  : ""}
                                {emp.license.issueDate && emp.license.expiryDate
                                  ? " · "
                                  : ""}
                                {emp.license.expiryDate
                                  ? `до ${emp.license.expiryDate.slice(0, 10)}`
                                  : ""}
                              </Typography>
                            )}
                            <Box
                              sx={{
                                display: "flex",
                                gap: 0.5,
                                flexWrap: "wrap",
                                mt: 0.5,
                              }}
                            >
                              {emp.license.categories?.map((cat) => (
                                <Chip
                                  key={cat.id}
                                  label={cat.code}
                                  size="small"
                                  color="success"
                                  variant="outlined"
                                />
                              ))}
                            </Box>
                          </Box>
                        ) : (
                          <Typography variant="body2" color="text.disabled">
                            Нет прав
                          </Typography>
                        )}
                      </Box>
                    </Stack>

                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<CardMembershipIcon fontSize="small" />}
                      onClick={() => onOpenLicenseModal(emp)}
                      sx={{ textTransform: "none", borderRadius: 2, mt: 1.5 }}
                      fullWidth
                    >
                      {emp.license ? "Редактировать права" : "+ Добавить права"}
                    </Button>
                  </Card>
                );
              })}
            </Box>

            {/* Десктопная таблица на всю ширину */}
            <TableContainer
              component={Paper}
              variant="outlined"
              sx={{
                display: { xs: "none", md: "block" },
                borderRadius: 2,
                width: "100%",
                overflowX: "auto",
              }}
            >
              <Table sx={{ width: "100%" }}>
                <TableHead sx={{ bgcolor: "grey.50" }}>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 700 }}>Таб. №</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>ФИО / СНИЛС</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Должности</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Контакты</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>
                      Удостоверение
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Категории</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700 }}>
                      Действия
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {employees.map((emp) => {
                    const empPositions = getEmployeePositions(emp);

                    return (
                      <TableRow key={emp.id} hover>
                        <TableCell sx={{ fontFamily: "monospace" }}>
                          {emp.tabNumber || "—"}
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {formatFullName(emp)}
                          </Typography>
                          {emp.snils && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{
                                fontFamily: "monospace",
                                display: "block",
                              }}
                            >
                              СНИЛС: {emp.snils}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          {empPositions.length > 0 ? (
                            <Box
                              sx={{
                                display: "flex",
                                gap: 0.5,
                                flexWrap: "wrap",
                                maxWidth: 260,
                              }}
                            >
                              {empPositions.map((pos) => (
                                <Chip
                                  key={pos.id}
                                  label={pos.title}
                                  size="small"
                                  color={pos.isPrimary ? "primary" : "default"}
                                  variant={
                                    pos.isPrimary ? "filled" : "outlined"
                                  }
                                />
                              ))}
                            </Box>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2">
                            {emp.phone || "—"}
                          </Typography>
                          {emp.email && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{ display: "block" }}
                            >
                              {emp.email}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          {emp.license ? (
                            <Box>
                              <Typography
                                variant="body2"
                                sx={{
                                  fontFamily: "monospace",
                                  fontWeight: 600,
                                }}
                              >
                                {emp.license.number}
                              </Typography>
                              {emp.license.issueDate && (
                                <Typography
                                  variant="caption"
                                  color="text.secondary"
                                  sx={{ display: "block" }}
                                >
                                  выд. {emp.license.issueDate.slice(0, 10)}
                                </Typography>
                              )}
                              {emp.license.expiryDate && (
                                <Typography
                                  variant="caption"
                                  color="text.secondary"
                                  sx={{ display: "block" }}
                                >
                                  до {emp.license.expiryDate.slice(0, 10)}
                                </Typography>
                              )}
                            </Box>
                          ) : (
                            <Typography variant="body2" color="text.disabled">
                              Нет прав
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          <Box
                            sx={{ display: "flex", gap: 0.5, flexWrap: "wrap" }}
                          >
                            {emp.license?.categories?.map((cat) => (
                              <Chip
                                key={cat.id}
                                label={cat.code}
                                size="small"
                                color="success"
                                variant="outlined"
                              />
                            ))}
                          </Box>
                        </TableCell>
                        <TableCell align="right">
                          <Box
                            sx={{
                              display: "flex",
                              justifyContent: "flex-end",
                              gap: 0.5,
                            }}
                          >
                            <Tooltip title="Редактировать сотрудника">
                              <IconButton
                                size="small"
                                color="primary"
                                onClick={() => onEditEmployee(emp)}
                              >
                                <EditIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            <Button
                              size="small"
                              variant="outlined"
                              startIcon={
                                <CardMembershipIcon fontSize="small" />
                              }
                              onClick={() => onOpenLicenseModal(emp)}
                              sx={{ textTransform: "none" }}
                            >
                              {emp.license ? "Права" : "+ Права"}
                            </Button>
                            <Tooltip title="Удалить сотрудника">
                              <IconButton
                                size="small"
                                color="error"
                                onClick={() => onDeleteEmployee(emp.id)}
                              >
                                <DeleteIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </Box>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </>
        )}
      </CardContent>
    </Card>
  );
}
