import { Router } from "express";
import { config } from "../../config/env.js";
import { sendSuccess } from "../../utils/apiResponse.js";

const router = Router();

router.get("/", (_req, res) => {
  sendSuccess(res, {
    message: "Public configuration",
    data: {
      currency: config.currency,
      minorUnitDigits: config.minorUnitDigits,
      commissionRateBps: config.commissionRateBps,
      referralBaseUrl: config.referralBaseUrl,
      demoCheckoutEnabled: config.demoCheckoutEnabled,
      payoutProvider: config.payoutProvider,
      demoProduct: {
        name: config.demoProductName,
        priceMinor: config.demoProductPriceMinor,
      },
    },
  });
});

export const configRoutes = router;
