#!/bin/bash

# =============================================
# University Bookstore Backend Deployment Script
# =============================================

set -e

echo "🚀 Starting University Bookstore Backend Deployment..."

# Load environment variables
if [ -f .env ]; then
    export $(cat .env | grep -v '^#' | xargs)
fi

# Configuration
APP_NAME="university-bookstore-backend"
DOCKER_IMAGE="bookstore-backend:latest"
BACKUP_DIR="./backup/$(date +%Y%m%d_%H%M%S)"
DEPLOYMENT_ENV=${1:-"production"}

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Logging functions
log_info() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

log_warn() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

log_debug() {
    echo -e "${BLUE}[DEBUG]${NC} $1"
}

# Check prerequisites
check_prerequisites() {
    log_info "Checking prerequisites..."
    
    # Check Docker
    if ! command -v docker &> /dev/null; then
        log_error "Docker is not installed"
        exit 1
    fi
    
    # Check Docker Compose
    if ! command -v docker-compose &> /dev/null; then
        log_error "Docker Compose is not installed"
        exit 1
    fi
    
    # Check if .env exists
    if [ ! -f .env ]; then
        log_error ".env file not found"
        exit 1
    fi
    
    log_info "Prerequisites check passed"
}

# Backup current deployment
backup_current() {
    log_info "Backing up current deployment..."
    
    mkdir -p $BACKUP_DIR
    
    # Backup Docker volumes
    if docker volume ls | grep -q "bookstore_mongodb_data"; then
        log_info "Backing up MongoDB data..."
        docker run --rm \
            -v bookstore_mongodb_data:/source \
            -v $(pwd)/$BACKUP_DIR:/backup \
            alpine tar czf /backup/mongodb_backup.tar.gz -C /source . || {
            log_warn "MongoDB backup failed, continuing..."
        }
    fi
    
    if docker volume ls | grep -q "bookstore_redis_data"; then
        log_info "Backing up Redis data..."
        docker run --rm \
            -v bookstore_redis_data:/source \
            -v $(pwd)/$BACKUP_DIR:/backup \
            alpine tar czf /backup/redis_backup.tar.gz -C /source . || {
            log_warn "Redis backup failed, continuing..."
        }
    fi
    
    # Backup application files
    log_info "Backing up application files..."
    tar czf $BACKUP_DIR/app_backup.tar.gz \
        --exclude=node_modules \
        --exclude=logs \
        --exclude=backup \
        --exclude=.git \
        . || {
        log_warn "Application backup failed, continuing..."
    }
    
    log_info "Backup completed: $BACKUP_DIR"
}

# Build Docker image
build_image() {
    log_info "Building Docker image..."
    docker build -t $DOCKER_IMAGE . || {
        log_error "Docker build failed"
        exit 1
    }
}

# Run database migrations
run_migrations() {
    log_info "Running database migrations..."
    docker-compose run --rm app npm run migrate || {
        log_error "Database migrations failed"
        exit 1
    }
}

# Seed initial data (only in development)
seed_data() {
    if [ "$DEPLOYMENT_ENV" = "development" ]; then
        log_info "Seeding initial data..."
        docker-compose run --rm app npm run seed || {
            log_warn "Data seeding failed, continuing..."
        }
    fi
}

# Deploy application
deploy_app() {
    log_info "Deploying application..."
    
    # Stop existing services
    docker-compose down || {
        log_warn "Failed to stop existing services, continuing..."
    }
    
    # Start services based on environment
    if [ "$DEPLOYMENT_ENV" = "production" ]; then
        docker-compose -f docker-compose.prod.yml up -d
    else
        docker-compose up -d
    fi
    
    # Wait for services to be healthy
    log_info "Waiting for services to be ready..."
    sleep 30
    
    # Run health check
    if curl -f http://localhost:5000/api/health > /dev/null 2>&1; then
        log_info "Health check passed"
    else
        log_error "Health check failed"
        exit 1
    fi
}

# Run tests (only in development)
run_tests() {
    if [ "$DEPLOYMENT_ENV" = "development" ]; then
        log_info "Running tests..."
        docker-compose run --rm app npm test || {
            log_warn "Tests failed, continuing..."
        }
    fi
}

# Cleanup old backups
cleanup_backups() {
    log_info "Cleaning up old backups..."
    find ./backup -name "*.tar.gz" -mtime +7 -delete || {
        log_warn "Backup cleanup failed, continuing..."
    }
}

# Main deployment process
main() {
    log_info "Starting deployment process for $DEPLOYMENT_ENV environment..."
    
    check_prerequisites
    backup_current
    build_image
    deploy_app
    
    # Wait a bit for services to stabilize
    sleep 10
    
    run_migrations
    seed_data
    run_tests
    cleanup_backups
    
    log_info "🎉 Deployment completed successfully!"
    log_info "📊 Application is running on http://localhost:5000"
    log_info "🔍 API Documentation: http://localhost:5000/api-docs"
    log_info "❤️  Health Check: http://localhost:5000/api/health"
    log_info "📝 Check logs: docker-compose logs -f app"
    
    # Show service status
    log_info "🔄 Service Status:"
    docker-compose ps
}

# Handle script interruption
cleanup() {
    log_warn "Deployment interrupted, cleaning up..."
    docker-compose down
    exit 1
}

# Set trap for cleanup
trap cleanup INT TERM

# Run main function
main "$@"