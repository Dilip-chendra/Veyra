# Google Artifact Registry — Container Repository Specification

## Overview

Container images built for Cloud Run deployment are stored in **Google Artifact Registry** in the `us-central1` region.

## Repository Configuration

- **Format**: Docker
- **Repository Name**: `veyra-repo`
- **Location**: `us-central1`
- **Encryption**: Google-managed encryption key (or CMEK)
- **Immutable Tags**: Enabled for release tags (`v*`), mutable for `:latest`

## Setup & Build Commands

```bash
# 1. Create Docker repository in Artifact Registry
gcloud artifacts repositories create veyra-repo \
  --repository-format=docker \
  --location=us-central1 \
  --description="Veyra AI Human Interviewer container repository"

# 2. Configure Docker authentication
gcloud auth configure-docker us-central1-docker.pkg.dev

# 3. Build image via Google Cloud Build (remote cache, zero local load)
gcloud builds submit \
  --tag us-central1-docker.pkg.dev/$PROJECT_ID/veyra-repo/veyra:latest
```
