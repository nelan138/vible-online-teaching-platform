# Test accounts

The [seed references](seed/) list 7 teachers and 63 students across four datasets. Passwords and active invitation codes stay private. The INV labels identify courses in these tables. The original seed workspace keeps the sign-in details in `local/accounts.md`, which Git ignores.

[Functional](#functional) · [Demo](#demo) · [Usability](#usability) · [Performance](#performance)

## Functional

C1 Software Engineering (`INV-03`) · C2 Databases (`INV-04`)

| Alias | Role | Name | Email | Initial access |
| --- | --- | --- | --- | --- |
| T1 | Teacher | Nguyễn Thảo Linh | `t1@vible.test` | Owns C1 |
| T2 | Teacher | Trần Minh Quân | `t2@vible.test` | Owns C2 |
| S1 | Student | Lê Ngọc An | `s1@vible.test` | C1 approved |
| S2 | Student | Phạm Hoài Nam | `s2@vible.test` | C1 pending |
| S3 | Student | Võ Thanh Hà | `s3@vible.test` | C1 rejected |
| S4 | Student | Đỗ Gia Bảo | `s4@vible.test` | No enrollment |

For TC-02 only, use `student01@example.test` as S1’s email and keep S1’s password. See the [case setup](seed.md#starting-state-by-test-case).

## Demo

C1 Software Engineering (`INV-01`) · C2 Databases (`INV-02`)

| Alias | Role | Name | Email | Initial access |
| --- | --- | --- | --- | --- |
| T1 | Teacher | Nguyễn Thảo Linh | `demo-t1@vible.test` | Owns C1 |
| T2 | Teacher | Trần Minh Quân | `demo-t2@vible.test` | Owns C2 |
| S1 | Student | Lê Ngọc An | `demo-s1@vible.test` | C1 approved |
| S2 | Student | Phạm Hoài Nam | `demo-s2@vible.test` | C1 pending |
| S3 | Student | Võ Thanh Hà | `demo-s3@vible.test` | C1 rejected |
| S4 | Student | Đỗ Gia Bảo | `demo-s4@vible.test` | No enrollment |

## Usability

The teacher owns Digital Skills Workshop (invite code `INV-25`). All five students start without enrollment requests.

| Alias | Role | Name | Email |
| --- | --- | --- | --- |
| T1 | Teacher | Ngô Thanh Mai | `guide@vible.test` |
| U1 | Student | Participant 01 | `usability01@vible.test` |
| U2 | Student | Participant 02 | `usability02@vible.test` |
| U3 | Student | Participant 03 | `usability03@vible.test` |
| U4 | Student | Participant 04 | `usability04@vible.test` |
| U5 | Student | Participant 05 | `usability05@vible.test` |

## Performance

Use `load01` through `load50` for the 50 concurrent sessions. Each student has 10 approved enrollments. Each teacher owns 10 courses.

| Alias | Role | Name | Email |
| --- | --- | --- | --- |
| T1 | Teacher | Bùi Thu Hương | `faculty01@vible.test` |
| T2 | Teacher | Trịnh Phúc Khang | `faculty02@vible.test` |
| load01 | Student | Trần Minh Anh | `load01@vible.test` |
| load02 | Student | Nguyễn Khánh Vy | `load02@vible.test` |
| load03 | Student | Võ Tú Uyên | `load03@vible.test` |
| load04 | Student | Đặng Bảo Ngọc | `load04@vible.test` |
| load05 | Student | Lê Hải Đăng | `load05@vible.test` |
| load06 | Student | Phan Thu Ngân | `load06@vible.test` |
| load07 | Student | Hoàng Đức Huy | `load07@vible.test` |
| load08 | Student | Phạm Thùy Dương | `load08@vible.test` |
| load09 | Student | Đoàn Trung Kiên | `load09@vible.test` |
| load10 | Student | Đỗ Duy Khoa | `load10@vible.test` |
| load11 | Student | Trần Thùy Dương | `load11@vible.test` |
| load12 | Student | Nguyễn Trung Kiên | `load12@vible.test` |
| load13 | Student | Võ Duy Khoa | `load13@vible.test` |
| load14 | Student | Đặng Minh Anh | `load14@vible.test` |
| load15 | Student | Lê Khánh Vy | `load15@vible.test` |
| load16 | Student | Phan Tú Uyên | `load16@vible.test` |
| load17 | Student | Hoàng Bảo Ngọc | `load17@vible.test` |
| load18 | Student | Phạm Hải Đăng | `load18@vible.test` |
| load19 | Student | Đoàn Thu Ngân | `load19@vible.test` |
| load20 | Student | Đỗ Đức Huy | `load20@vible.test` |
| load21 | Student | Trần Hải Đăng | `load21@vible.test` |
| load22 | Student | Nguyễn Thu Ngân | `load22@vible.test` |
| load23 | Student | Võ Đức Huy | `load23@vible.test` |
| load24 | Student | Đặng Thùy Dương | `load24@vible.test` |
| load25 | Student | Lê Trung Kiên | `load25@vible.test` |
| load26 | Student | Phan Duy Khoa | `load26@vible.test` |
| load27 | Student | Hoàng Minh Anh | `load27@vible.test` |
| load28 | Student | Phạm Khánh Vy | `load28@vible.test` |
| load29 | Student | Đoàn Tú Uyên | `load29@vible.test` |
| load30 | Student | Đỗ Bảo Ngọc | `load30@vible.test` |
| load31 | Student | Trần Khánh Vy | `load31@vible.test` |
| load32 | Student | Nguyễn Tú Uyên | `load32@vible.test` |
| load33 | Student | Võ Bảo Ngọc | `load33@vible.test` |
| load34 | Student | Đặng Hải Đăng | `load34@vible.test` |
| load35 | Student | Lê Thu Ngân | `load35@vible.test` |
| load36 | Student | Phan Đức Huy | `load36@vible.test` |
| load37 | Student | Hoàng Thùy Dương | `load37@vible.test` |
| load38 | Student | Phạm Trung Kiên | `load38@vible.test` |
| load39 | Student | Đoàn Duy Khoa | `load39@vible.test` |
| load40 | Student | Đỗ Minh Anh | `load40@vible.test` |
| load41 | Student | Trần Trung Kiên | `load41@vible.test` |
| load42 | Student | Nguyễn Duy Khoa | `load42@vible.test` |
| load43 | Student | Võ Minh Anh | `load43@vible.test` |
| load44 | Student | Đặng Khánh Vy | `load44@vible.test` |
| load45 | Student | Lê Tú Uyên | `load45@vible.test` |
| load46 | Student | Phan Bảo Ngọc | `load46@vible.test` |
| load47 | Student | Hoàng Hải Đăng | `load47@vible.test` |
| load48 | Student | Phạm Thu Ngân | `load48@vible.test` |
| load49 | Student | Đoàn Đức Huy | `load49@vible.test` |
| load50 | Student | Đỗ Thùy Dương | `load50@vible.test` |
