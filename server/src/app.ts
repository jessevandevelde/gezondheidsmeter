import express from 'express';
import authRouter from './auth';
import healthRouter from './health';

const app = express();

app.use('/api/auth', authRouter);
app.use(express.json());
app.use('/api/health', healthRouter);

export default app;
