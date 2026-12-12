package repository

import (
	"fmt"
	"log"
	"os"
	"strings"

	"frame-scan/backend/internal/domain"

	"github.com/glebarez/sqlite"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
	"gorm.io/gorm/schema"
)

// Store wraps the GORM database handle.
type Store struct {
	DB *gorm.DB
}

// NewStore connects to PostgreSQL when DATABASE_URL is provided,
// otherwise falls back to a local pure-Go SQLite file.
func NewStore() (*Store, error) {
	dbURL := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	var dialector gorm.Dialector
	var engine string

	if strings.HasPrefix(dbURL, "postgres://") || strings.HasPrefix(dbURL, "postgresql://") {
		dialector = postgres.Open(dbURL)
		engine = "PostgreSQL"
	} else {
		sqlitePath := strings.TrimSpace(os.Getenv("SQLITE_PATH"))
		if sqlitePath == "" {
			sqlitePath = "frame-scan.db"
		}
		dialector = sqlite.Open(sqlitePath)
		engine = fmt.Sprintf("SQLite (%s)", sqlitePath)
	}

	db, err := gorm.Open(dialector, &gorm.Config{
		Logger: logger.Default.LogMode(logger.Warn),
		NamingStrategy: schema.NamingStrategy{
			TablePrefix: "fs_",
		},
	})
	if err != nil {
		return nil, fmt.Errorf("failed to connect to %s: %w", engine, err)
	}

	if !strings.HasPrefix(dbURL, "postgres://") && !strings.HasPrefix(dbURL, "postgresql://") {
		_ = db.Exec("PRAGMA foreign_keys = ON").Error
	}

	log.Printf("[db] connected using %s", engine)

	if err := db.AutoMigrate(&domain.User{}, &domain.PVCProfile{}, &domain.Project{}, &domain.PozTemplate{}, &domain.Window{}, &domain.ProjectAccessory{}); err != nil {
		return nil, fmt.Errorf("failed to migrate schema: %w", err)
	}

	store := &Store{DB: db}
	if err := store.SeedProfiles(); err != nil {
		return nil, err
	}
	return store, nil
}

// Close closes the underlying SQL connection pool.
func (s *Store) Close() error {
	if s == nil || s.DB == nil {
		return nil
	}
	sqlDB, err := s.DB.DB()
	if err != nil {
		return err
	}
	return sqlDB.Close()
}

// SeedProfiles idempotently ensures default PVC profiles exist.
func (s *Store) SeedProfiles() error {
	for _, p := range domain.DefaultPVCProfiles() {
		var existing domain.PVCProfile
		err := s.DB.Where("code = ?", p.Code).First(&existing).Error
		if err == gorm.ErrRecordNotFound {
			if createErr := s.DB.Create(&p).Error; createErr != nil {
				return fmt.Errorf("failed to seed profile %s: %w", p.Code, createErr)
			}
		} else if err != nil {
			return err
		} else if existing.GlassRebateMM <= 0 {
			// Rows created before the glazing-rebate column existed.
			if updErr := s.DB.Model(&existing).Update("glass_rebate_mm", p.GlassRebateMM).Error; updErr != nil {
				return fmt.Errorf("failed to update profile %s: %w", p.Code, updErr)
			}
		}
	}
	return nil
}

