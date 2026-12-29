// Entry point for AWS Lambda behind API Gateway: the same Express app, no server to keep running.
import serverless from 'serverless-http'
import { app } from './app.js'

export const handler = serverless(app, { binary: ['application/pdf'] })
