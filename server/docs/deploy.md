# Manual Backend Deployment

## 1. Build & push image (local)

```bash
docker buildx build --platform linux/amd64 -t markloop:latest .

aws ecr get-login-password --region ap-southeast-1 --profile markloop \
  | docker login --username AWS --password-stdin <AWS_ACCOUNT_ID>.dkr.ecr.ap-southeast-1.amazonaws.com

docker tag markloop:latest <AWS_ACCOUNT_ID>.dkr.ecr.ap-southeast-1.amazonaws.com/markloop:latest
docker push <AWS_ACCOUNT_ID>.dkr.ecr.ap-southeast-1.amazonaws.com/markloop:latest
```

## 2. Pull & run (EC2)

Log into the console, then SSH into EC2:

```bash
docker pull <AWS_ACCOUNT_ID>.dkr.ecr.ap-southeast-1.amazonaws.com/markloop:latest
docker stop markloop && docker rm markloop
docker run --name markloop -p 80:3000 --env-file .env -d \
  <AWS_ACCOUNT_ID>.dkr.ecr.ap-southeast-1.amazonaws.com/markloop:latest
```

## AWS Resources

- **S3:** https://ap-southeast-1.console.aws.amazon.com/s3/buckets/markloop?region=ap-southeast-1&tab=objects
- **ECR:** https://ap-southeast-1.console.aws.amazon.com/ecr/repositories/private/<AWS_ACCOUNT_ID>/markloop/_/details?region=ap-southeast-1
- **EC2:** https://ap-southeast-1.console.aws.amazon.com/ec2/home?region=ap-southeast-1#InstanceDetails:instanceId=<EC2_INSTANCE_ID>
