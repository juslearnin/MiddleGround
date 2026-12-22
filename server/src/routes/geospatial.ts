import { Router } from "express";
import {
  discoverAndSolveHandler,
  discoverGeospatialHandler,
  geocodeHandler,
} from "../controllers/geospatialController";

export const geospatialRouter = Router();

geospatialRouter.post("/geocode", geocodeHandler);
geospatialRouter.post("/discover", discoverGeospatialHandler);
geospatialRouter.post("/discover-and-solve", discoverAndSolveHandler);
