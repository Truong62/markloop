# Backend Deployment

The backend runs on AWS Lambda as a container image (this `Dockerfile` plus the Lambda Web Adapter), behind CloudFront, with Aurora PostgreSQL, EventBridge Scheduler and AppSync Events. Nothing is deployed by hand from this folder any more.

- Infrastructure and deploy commands: [`../../infra`](../../infra) (AWS CDK, builds and pushes the image from this `Dockerfile`).
- Step-by-step deploy and cutover: section 7 of [`../../infra/aws-serverless-design.md`](../../infra/aws-serverless-design.md).
- Checks to run after a deploy: section 9 of the same document.

## Running the image outside Lambda

The image still starts as a plain HTTP server (`docker run -p 3000:3000 --env-file .env <image>`); the Lambda Web Adapter extension only runs inside Lambda.

## Scheduled jobs

There is no in-process cron. EventBridge Scheduler invokes the function and the adapter forwards the event to `POST /internal/events`. To run a job by hand (local or deployed):

```bash
curl -X POST "$API_URL/internal/events" \
  -H 'content-type: application/json' \
  -d '{"job":"daily-maintenance","secret":"<CRON_SECRET>"}'
```

Jobs: `daily-maintenance`, `ai-sweep`. A wrong or unset `CRON_SECRET` returns 403.
