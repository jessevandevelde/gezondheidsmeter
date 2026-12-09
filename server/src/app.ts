import express from 'express';
import authRouter from './auth';
import checkinRouter from './checkin';
import healthRouter from './health';

const app = express();

app.use('/api/auth', authRouter);
app.use('/api/checkin', checkinRouter);
app.use(express.json());
app.use('/api/health', healthRouter);

export default app;
