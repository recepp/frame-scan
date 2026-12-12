package service

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"os"
	"strings"
	"time"

	"frame-scan/backend/internal/domain"
	"frame-scan/backend/internal/repository"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

var (
	ErrUnauthorized   = errors.New("oturum geçersiz veya süresi dolmuş")
	ErrForbidden      = errors.New("bu işlem için yetkiniz yok")
	ErrInvalidCreds   = errors.New("e-posta veya şifre hatalı")
	ErrEmailTaken     = errors.New("bu e-posta adresi zaten kayıtlı")
)

type AuthClaims struct {
	UserID uint   `json:"uid"`
	Email  string `json:"email"`
	Name   string `json:"name"`
	Role   string `json:"role"`
	Exp    int64  `json:"exp"`
}

type AuthService struct {
	store  *repository.Store
	secret []byte
}

const (
	legacyAdminEmail    = "admin@framescan.local"
	legacyAdminPassword = "framescan123"
	minProdSecretLen    = 32
)

// IsProduction reports whether the server runs in a production-like environment
// (APP_ENV=production or any Railway deployment).
func IsProduction() bool {
	if strings.EqualFold(strings.TrimSpace(os.Getenv("APP_ENV")), "production") {
		return true
	}
	return strings.TrimSpace(os.Getenv("RAILWAY_ENVIRONMENT")) != "" ||
		strings.TrimSpace(os.Getenv("RAILWAY_ENVIRONMENT_NAME")) != ""
}

// NewAuthService builds the auth service. In production it refuses to start
// without a strong JWT_SECRET and never creates an account with a known password.
func NewAuthService(store *repository.Store) (*AuthService, error) {
	prod := IsProduction()
	secret := strings.TrimSpace(os.Getenv("JWT_SECRET"))
	if prod {
		if len(secret) < minProdSecretLen || secret == "change-me-in-production" {
			return nil, fmt.Errorf("JWT_SECRET üretimde en az %d karakterlik rastgele bir değer olmalıdır", minProdSecretLen)
		}
	} else if secret == "" {
		log.Printf("[auth] UYARI: JWT_SECRET tanımlı değil, yalnızca lokal geliştirme anahtarı kullanılıyor")
		secret = "framescan-local-dev-secret-not-for-production"
	}
	svc := &AuthService{
		store:  store,
		secret: []byte(secret),
	}
	if err := svc.seedAdmin(prod); err != nil {
		return nil, err
	}
	return svc, nil
}

// seedAdmin ensures an admin account exists.
//   - ADMIN_EMAIL / ADMIN_PASSWORD override the account to create.
//   - Outside production the legacy demo account (admin@framescan.local / framescan123) is created as before.
//   - In production the legacy demo password is never accepted: if the legacy account still has it,
//     its password is replaced by ADMIN_PASSWORD (when given) or locked with a random one.
func (a *AuthService) seedAdmin(prod bool) error {
	email := strings.ToLower(strings.TrimSpace(os.Getenv("ADMIN_EMAIL")))
	if email == "" {
		email = legacyAdminEmail
	}
	password := os.Getenv("ADMIN_PASSWORD")

	if prod {
		if password != "" && len(password) < 10 {
			return errors.New("ADMIN_PASSWORD üretimde en az 10 karakter olmalıdır")
		}
		legacyReplacement := ""
		if email == legacyAdminEmail {
			legacyReplacement = password
		}
		if err := a.retireLegacyAdminPassword(legacyReplacement); err != nil {
			return err
		}
		if password == "" {
			return nil
		}
	} else if password == "" {
		password = legacyAdminPassword
	}

	var existing domain.User
	err := a.store.DB.Where("email = ?", email).First(&existing).Error
	if err == nil {
		return nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	if err := a.store.DB.Create(&domain.User{
		Name:         "FrameScan Admin",
		Email:        email,
		PasswordHash: string(hash),
		Role:         "admin",
	}).Error; err != nil {
		return err
	}
	log.Printf("[auth] admin hesabı oluşturuldu: %s", email)
	return nil
}

// retireLegacyAdminPassword makes sure the publicly known demo password no longer works in production.
func (a *AuthService) retireLegacyAdminPassword(replacement string) error {
	var legacy domain.User
	if err := a.store.DB.Where("email = ?", legacyAdminEmail).First(&legacy).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil
		}
		return err
	}
	if bcrypt.CompareHashAndPassword([]byte(legacy.PasswordHash), []byte(legacyAdminPassword)) != nil {
		return nil // password was already changed
	}
	newPassword := replacement
	if newPassword == "" {
		buf := make([]byte, 32)
		if _, err := rand.Read(buf); err != nil {
			return err
		}
		newPassword = hex.EncodeToString(buf)
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(newPassword), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	if err := a.store.DB.Model(&legacy).Update("password_hash", string(hash)).Error; err != nil {
		return err
	}
	if replacement == "" {
		log.Printf("[auth] UYARI: %s hesabının bilinen demo şifresi kilitlendi. Giriş için ADMIN_PASSWORD tanımlayın.", legacyAdminEmail)
	} else {
		log.Printf("[auth] %s hesabının demo şifresi ADMIN_PASSWORD ile değiştirildi", legacyAdminEmail)
	}
	return nil
}

type RegisterInput struct {
	Name     string `json:"name"`
	Email    string `json:"email"`
	Password string `json:"password"`
}

type LoginInput struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

type AuthResponse struct {
	Token string      `json:"token"`
	User  domain.User `json:"user"`
}

func (a *AuthService) Register(in RegisterInput) (AuthResponse, error) {
	name := strings.TrimSpace(in.Name)
	email := strings.ToLower(strings.TrimSpace(in.Email))
	if name == "" || email == "" || len(in.Password) < 6 {
		return AuthResponse{}, fmt.Errorf("%w: ad, geçerli e-posta ve en az 6 karakter şifre gereklidir", ErrBadRequest)
	}

	var existing domain.User
	if err := a.store.DB.Where("email = ?", email).First(&existing).Error; err == nil {
		return AuthResponse{}, ErrEmailTaken
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
	if err != nil {
		return AuthResponse{}, err
	}

	user := domain.User{
		Name:         name,
		Email:        email,
		PasswordHash: string(hash),
		Role:         "user",
	}
	if err := a.store.DB.Create(&user).Error; err != nil {
		return AuthResponse{}, err
	}

	token, err := a.SignToken(user)
	if err != nil {
		return AuthResponse{}, err
	}
	return AuthResponse{Token: token, User: user}, nil
}

func (a *AuthService) Login(in LoginInput) (AuthResponse, error) {
	email := strings.ToLower(strings.TrimSpace(in.Email))
	if email == "" || in.Password == "" {
		return AuthResponse{}, ErrInvalidCreds
	}

	var user domain.User
	if err := a.store.DB.Where("email = ?", email).First(&user).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return AuthResponse{}, ErrInvalidCreds
		}
		return AuthResponse{}, err
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(in.Password)); err != nil {
		return AuthResponse{}, ErrInvalidCreds
	}

	token, err := a.SignToken(user)
	if err != nil {
		return AuthResponse{}, err
	}
	return AuthResponse{Token: token, User: user}, nil
}

func (a *AuthService) GetUserByID(id uint) (domain.User, error) {
	var user domain.User
	if err := a.store.DB.First(&user, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return domain.User{}, ErrUnauthorized
		}
		return domain.User{}, err
	}
	return user, nil
}

// SignToken creates a compact HS256 JWT token valid for 7 days.
func (a *AuthService) SignToken(user domain.User) (string, error) {
	header := base64.RawURLEncoding.EncodeToString([]byte(`{"alg":"HS256","typ":"JWT"}`))
	role := user.Role
	if role == "" {
		role = "user"
	}
	claims := AuthClaims{
		UserID: user.ID,
		Email:  user.Email,
		Name:   user.Name,
		Role:   role,
		Exp:    time.Now().Add(7 * 24 * time.Hour).Unix(),
	}
	payloadBytes, err := json.Marshal(claims)
	if err != nil {
		return "", err
	}
	payload := base64.RawURLEncoding.EncodeToString(payloadBytes)
	signingInput := header + "." + payload
	sig := a.hmacSign(signingInput)
	return signingInput + "." + sig, nil
}

// VerifyToken validates signature and expiration, returning parsed AuthClaims.
func (a *AuthService) VerifyToken(token string) (AuthClaims, error) {
	parts := strings.Split(strings.TrimSpace(token), ".")
	if len(parts) != 3 {
		return AuthClaims{}, ErrUnauthorized
	}
	signingInput := parts[0] + "." + parts[1]
	expectedSig := a.hmacSign(signingInput)
	if !hmac.Equal([]byte(parts[2]), []byte(expectedSig)) {
		return AuthClaims{}, ErrUnauthorized
	}
	rawPayload, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return AuthClaims{}, ErrUnauthorized
	}
	var claims AuthClaims
	if err := json.Unmarshal(rawPayload, &claims); err != nil {
		return AuthClaims{}, ErrUnauthorized
	}
	if claims.Exp < time.Now().Unix() {
		return AuthClaims{}, ErrUnauthorized
	}
	return claims, nil
}

func (a *AuthService) hmacSign(input string) string {
	mac := hmac.New(sha256.New, a.secret)
	mac.Write([]byte(input))
	return base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}

type AdminCreateUserInput struct {
	Name     string `json:"name"`
	Email    string `json:"email"`
	Password string `json:"password"`
	Role     string `json:"role"`
}

type AdminUpdateUserInput struct {
	Name string `json:"name"`
	Role string `json:"role"`
}

func (a *AuthService) CreateUserByAdmin(in AdminCreateUserInput) (domain.User, error) {
	name := strings.TrimSpace(in.Name)
	email := strings.ToLower(strings.TrimSpace(in.Email))
	role := strings.TrimSpace(in.Role)
	if role != "admin" {
		role = "user"
	}
	if name == "" || email == "" || len(in.Password) < 6 {
		return domain.User{}, fmt.Errorf("%w: ad, e-posta ve en az 6 karakter şifre zorunludur", ErrBadRequest)
	}
	var existing domain.User
	if err := a.store.DB.Where("email = ?", email).First(&existing).Error; err == nil {
		return domain.User{}, ErrEmailTaken
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
	if err != nil {
		return domain.User{}, err
	}
	user := domain.User{
		Name:         name,
		Email:        email,
		PasswordHash: string(hash),
		Role:         role,
	}
	if err := a.store.DB.Create(&user).Error; err != nil {
		return domain.User{}, err
	}
	return user, nil
}

func (a *AuthService) UpdateUserByAdmin(targetID uint, in AdminUpdateUserInput) (domain.User, error) {
	var user domain.User
	if err := a.store.DB.First(&user, targetID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return domain.User{}, ErrNotFound
		}
		return domain.User{}, err
	}
	updates := map[string]any{}
	if n := strings.TrimSpace(in.Name); n != "" {
		updates["name"] = n
		user.Name = n
	}
	if in.Role == "admin" || in.Role == "user" {
		updates["role"] = in.Role
		user.Role = in.Role
	}
	if len(updates) > 0 {
		if err := a.store.DB.Model(&user).Updates(updates).Error; err != nil {
			return domain.User{}, err
		}
	}
	return user, nil
}

func (a *AuthService) DeleteUserByAdmin(actingAdminID, targetID uint) error {
	if actingAdminID == targetID {
		return fmt.Errorf("%w: kendi admin hesabınızı silemezsiniz", ErrBadRequest)
	}
	res := a.store.DB.Delete(&domain.User{}, targetID)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return ErrNotFound
	}
	return nil
}

