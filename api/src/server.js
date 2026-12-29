// Runs the API on your computer. On AWS, lambda.js is used instead.
import { app } from './app.js'

const port = process.env.PORT || 4000
app.listen(port, () => console.log(`API on http://localhost:${port}`))
