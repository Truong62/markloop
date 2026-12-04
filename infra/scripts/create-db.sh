#!/usr/bin/env bash
set -euo pipefail

readonly REGION="ap-southeast-1"
readonly CLUSTER="markloop"
readonly DATABASE_NAME="postgres"
readonly MIN_CAPACITY="0"
readonly MAX_CAPACITY="2"
readonly AUTO_PAUSE_SECONDS="300"
readonly BACKUP_RETENTION_DAYS="1"

export AWS_PAGER=""

fail() {
  echo "create-db: $*" >&2
  exit 1
}

rds() {
  aws rds "$@" --region "$REGION"
}

describe() {
  rds describe-db-clusters --db-cluster-identifier "$CLUSTER" --query "DBClusters[0].$1" --output text
}

cluster_exists() {
  rds describe-db-clusters --db-cluster-identifier "$CLUSTER" >/dev/null 2>&1
}

create_cluster() {
  rds create-db-cluster \
    --db-cluster-identifier "$CLUSTER" \
    --engine aurora-postgresql \
    --with-express-configuration \
    --deletion-protection \
    >/dev/null ||
    fail "create-db-cluster was rejected and nothing was created. 'Unknown options' means this AWS CLI ($(aws --version 2>&1)) predates --with-express-configuration: upgrade it and run again."
}

wait_until_available() {
  rds wait db-cluster-available --db-cluster-identifier "$CLUSTER" ||
    fail "cluster $CLUSTER did not become available; check it in the RDS console and run this script again"
}

apply_capacity_and_backup() {
  rds modify-db-cluster \
    --db-cluster-identifier "$CLUSTER" \
    --serverless-v2-scaling-configuration "MinCapacity=$MIN_CAPACITY,MaxCapacity=$MAX_CAPACITY,SecondsUntilAutoPause=$AUTO_PAUSE_SECONDS" \
    --backup-retention-period "$BACKUP_RETENTION_DAYS" \
    --deletion-protection \
    --apply-immediately \
    >/dev/null ||
    fail "cluster $CLUSTER exists but modify-db-cluster rejected the capacity range or the backup retention. It keeps the express defaults until you set them in the RDS console; then run this script again to verify."
}

require_setting() {
  local description="$1"
  local expression="$2"
  [[ "$(describe "$expression")" == "True" ]] ||
    fail "cluster $CLUSTER does not have $description. Fix it in the RDS console, then run this script again to verify."
}

verify_cluster() {
  require_setting "a minimum capacity of $MIN_CAPACITY ACU" "ServerlessV2ScalingConfiguration.MinCapacity == \`$MIN_CAPACITY\`"
  require_setting "a maximum capacity of $MAX_CAPACITY ACU" "ServerlessV2ScalingConfiguration.MaxCapacity == \`$MAX_CAPACITY\`"
  require_setting "auto-pause after $AUTO_PAUSE_SECONDS seconds" "ServerlessV2ScalingConfiguration.SecondsUntilAutoPause == \`$AUTO_PAUSE_SECONDS\`"
  require_setting "IAM database authentication" "IAMDatabaseAuthenticationEnabled == \`true\`"
  require_setting "deletion protection" "DeletionProtection == \`true\`"
  require_setting "a backup retention of $BACKUP_RETENTION_DAYS day" "BackupRetentionPeriod == \`$BACKUP_RETENTION_DAYS\`"
}

print_env_lines() {
  local endpoint port user resource_id
  endpoint="$(describe Endpoint)"
  port="$(describe Port)"
  user="$(describe MasterUsername)"
  resource_id="$(describe DbClusterResourceId)"
  for value in "$endpoint" "$port" "$user" "$resource_id"; do
    [[ -n "$value" && "$value" != "None" ]] ||
      fail "cluster $CLUSTER does not report its endpoint, port, user and resource id yet; run this script again in a minute"
  done
  echo "Cluster $CLUSTER is ready. Put these two lines in infra/.env.production:"
  echo "DATABASE_URL=postgresql://$user@$endpoint:$port/$DATABASE_NAME?sslmode=require"
  echo "DB_CLUSTER_RESOURCE_ID=$resource_id"
}

main() {
  command -v aws >/dev/null || fail "the AWS CLI is not installed"
  if cluster_exists; then
    echo "create-db: cluster $CLUSTER already exists, skipping creation"
  else
    create_cluster
  fi
  wait_until_available
  apply_capacity_and_backup
  wait_until_available
  verify_cluster
  print_env_lines
}

main
