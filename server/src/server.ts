import process from 'node:process';
import app from './app';

const defaultPort = 3000;
const port = Number(process.env['PORT'] ?? defaultPort);

app.listen(port);
