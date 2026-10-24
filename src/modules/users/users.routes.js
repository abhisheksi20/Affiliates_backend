import { z } from "zod";
import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { sendSuccess } from "../../utils/apiResponse.js";
import { validate } from "../../middleware/validate.js";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import {
  emailSchema,
  optionalTextSchema,
  textSchema,
} from "../../validators/common.js";
import { createUserAccount } from "../../utils/auth.js";
import { presentAffiliate, presentUser } from "../../utils/presenters.js";

const router = Router();
router.use(authenticate, authorize("ADMIN"));

const createSchema = z.object({
  body: z
    .object({
      name: textSchema(2, 80),
      email: emailSchema,
      password: z.string().min(8).max(72),
      role: z.enum(["AFFILIATE", "AFFILIATE_MANAGER", "FINANCE", "ADMIN"]),
      payoutLabel: optionalTextSchema(80),
    })
    .strict(),
  query: z.object({}).strict(),
  params: z.object({}).strict(),
});

router.post(
  "/",
  validate(createSchema),
  asyncHandler(async (req, res) => {
    const { user, affiliate } = await createUserAccount(req.validated.body);
    sendSuccess(res, {
      status: 201,
      message: "User created",
      data: {
        user: presentUser(user),
        affiliate: affiliate ? presentAffiliate(affiliate) : null,
        password: req.validated.body.password,
      },
    });
  }),
);

export const userRoutes = router;
