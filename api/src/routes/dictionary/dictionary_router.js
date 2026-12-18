const express = require("express");
const router = express.Router();

const driverLicenseCategoryRoutes = require("./routes/driver_license_category_routes");
const driverLicenseRoutes = require("./routes/driver_license_routes");
const licenseCategoryRoutes = require("./routes/license_category_routes");
const positionRoutes = require("./routes/position_routes");
const employeeRoutes = require("./routes/employee_routes");
const fuelTypeRoutes = require("./routes/fuel_type_routes");
const vehicleRoutes = require("./routes/vehicle_routes");
const trailerRoutes = require("./routes/trailer_routes");
const clientRoutes = require("./routes/client_routes");
const companyDetailsRoutes = require("./routes/company_details_routes");
const communicationTypeRoutes = require("./routes/communication_type_routes");
const transportTypeRoutes = require("./routes/transport_type_routes");
const ownerOrgMarkRoutes = require("./routes/owner_org_mark_routes");

router.use("/communication-types", communicationTypeRoutes);
router.use("/transport-types", transportTypeRoutes);
router.use("/owner-org-marks", ownerOrgMarkRoutes);
router.use("/license-categories-map", driverLicenseCategoryRoutes);
router.use("/licenses", driverLicenseRoutes);
router.use("/categories", licenseCategoryRoutes);
router.use("/positions", positionRoutes);
router.use("/employee", employeeRoutes);
router.use("/fuel-types", fuelTypeRoutes);
router.use("/vehicles", vehicleRoutes);
router.use("/trailers", trailerRoutes);
router.use("/clients", clientRoutes);
router.use("/company-details", companyDetailsRoutes);

module.exports = router;
