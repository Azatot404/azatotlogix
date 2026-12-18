const express = require("express");
const router = express.Router();

const waybill_monthly = require("./routes/waybill_monthly_register_routes");
const waybill_medical = require("./routes/waybill_medical_register_routes");
const waybill = require("./routes/waybill_routes");

router.use("/monthly-register", waybill_monthly);
router.use("/medical-register", waybill_medical);
router.use("/", waybill);

module.exports = router;
