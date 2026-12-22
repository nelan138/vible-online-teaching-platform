# Deploy Vible from main

The [Render Blueprint](../../render.yaml) runs the Nuxt site and API in one Free web service in Singapore. Neon hosts Postgres, the private `vible-files` bucket, and the daily cleanup function in the same region.

## First deployment

1. Merge the deployment changes into `main`. In Render, choose **New → Blueprint** and connect the GitHub repository through your GitHub account. Select `main` and the root `render.yaml`. Connecting through GitHub enables automatic deployments.
2. Enter the five values from the local, Git-ignored `src/web/.env.render` in the matching Render fields. Never commit the file or paste secrets into a PR. For a new environment, use the unpooled Neon connection string for `NUXT_DATABASE_URL` and the private bucket's S3 settings for `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, and `AWS_SECRET_ACCESS_KEY`.
3. Confirm the workspace is Hobby, the instance is Free and there is no linked payment method. Apply the Blueprint. Render generates the JWT secret and supplies the HTTPS origin. Keep the generated secret stable across deploys.
4. Open `/api/health` on the assigned Render URL and check for `{"ok":true}`. Test sign-in and a private file upload and download. Health alone does not check Neon.

## Subsequent deployments

Each push or merge to `main` triggers a Node build. After compilation, Drizzle applies pending migrations before the new version starts. Keep migrations compatible with the currently running version. The service can sleep after 15 minutes of inactivity. Free usage limits can suspend service.

The cleanup function runs independently at 03:00 UTC and preserves files younger than 24 hours. When its code changes, run the following from `src/web` with the Neon CLI authenticated and `NEON_PROJECT_ID` set to the intended project.

```sh
neon functions deploy reconcile --src workers/reconciler/neon.ts --branch main
neon triggers list --branch main
```

Only on a fresh project where the schedule is missing, create it once.

```sh
neon triggers create --branch main --function-slug reconcile --name nightly-cleanup --cron '0 3 * * *'
```
