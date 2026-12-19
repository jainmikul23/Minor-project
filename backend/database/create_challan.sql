CREATE TABLE IF NOT EXISTS Challan (
    challan_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    complaint_id BIGINT NOT NULL UNIQUE,
    assignment_id BIGINT NOT NULL,
    worker_id BIGINT NOT NULL,
    department_id BIGINT,
    user_id BIGINT NOT NULL,
    reason VARCHAR(400) NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    file_type VARCHAR(32) NOT NULL,
    document_data MEDIUMBLOB NOT NULL,
    status ENUM('pending','approved','waived','demo_paid') NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    reviewed_by VARCHAR(128),
    reviewed_at TIMESTAMP NULL,
    demo_paid_at TIMESTAMP NULL,
    INDEX (user_id), INDEX (worker_id), INDEX (department_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
