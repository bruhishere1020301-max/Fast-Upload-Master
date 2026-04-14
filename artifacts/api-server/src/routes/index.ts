import { Router, type IRouter } from "express";
import healthRouter from "./health";
import videosRouter from "./videos";
import seriesRouter from "./series";
import chatRouter from "./chat";

const router: IRouter = Router();

router.use(healthRouter);
router.use(videosRouter);
router.use(seriesRouter);
router.use(chatRouter);

export default router;
