import { Router } from "express";
import { solveFairnessHandler } from "../controllers/fairnessController";

export const fairnessRouter = Router();

fairnessRouter.post("/solve", solveFairnessHandler);
