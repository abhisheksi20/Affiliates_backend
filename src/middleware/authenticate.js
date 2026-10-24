import { User } from "../models/User.js";
import { verifyAccessToken } from "../utils/tokens.js";
import { AuthenticationError } from "../errors/AppError.js";

export async function authenticate(req, _res, next) {
  try {
    const header = req.get("authorization") || "";
    const [scheme, token] = header.split(" ");
    if (scheme !== "Bearer" || !token) {
      throw new AuthenticationError("Authentication is required");
    }

    const payload = verifyAccessToken(token);
    const user = await User.findById(payload.sub);
    if (!user || user.status !== "ACTIVE") {
      throw new AuthenticationError("Authentication is required");
    }

    req.user = {
      id: user.id,
      role: user.role,
      email: user.email,
      name: user.name,
    };
    next();
  } catch (error) {
    next(error);
  }
}
