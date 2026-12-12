param(
    [string]$Region = "ap-southeast-2",
    [string]$AccountId = "457951842842"
)

$ErrorActionPreference = "Stop"
$Registry = "$AccountId.dkr.ecr.$Region.amazonaws.com"

Write-Host "Creating ECR repositories in $Region (if they do not exist)..."
foreach ($repo in @("project1-frontend", "project1-backend")) {
    aws ecr describe-repositories --repository-names $repo --region $Region *> $null
    if ($LASTEXITCODE -ne 0) {
        aws ecr create-repository --repository-name $repo --region $Region | Out-Null
    }
}

Write-Host "Logging into ECR ($Registry)..."
aws ecr get-login-password --region $Region | docker login --username AWS --password-stdin $Registry

Write-Host "Building and pushing frontend..."
docker build -t project1-frontend ../frontend
docker tag project1-frontend:latest "$Registry/project1-frontend:latest"
docker push "$Registry/project1-frontend:latest"

Write-Host "Building and pushing backend..."
docker build -t project1-backend ../backend
docker tag project1-backend:latest "$Registry/project1-backend:latest"
docker push "$Registry/project1-backend:latest"

Write-Host "Successfully pushed images to $Registry"
