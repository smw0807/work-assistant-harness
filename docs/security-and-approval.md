# 보안과 승인 경계

## 문서의 목적과 상태

이 문서는 행위별 승인과 계약별 보안 요구사항의 기준이다. 문서를 작성하거나 `AGENTS.md`에 규칙을 넣었다는 이유로 보호 장치가 작동한다고 간주하지 않는다. 코드, 권한 설정과 실패 테스트로 검증한 기능만 사용한다. 단계별 제외 범위는 해당 계약에 적용되며, 이후 별도 계약의 구현·승인을 대신하거나 취소하지 않는다.

## 목차

- [신뢰 경계](#1-신뢰-경계)와 [회사 수정안·적용 계약](#회사-수정안과-적용의-계약별-경계)
- [행위별 승인](#2-행위별-승인)과 [승인 계획·소비](#3-승인-전-보여-줄-계획)
- [읽기 전용 강제](#4-읽기-전용은-권한으로-강제한다)와 [승인 후 격리](#5-승인-후-실행의-격리)
- [Slack 수신·외부 전송](#6-slack과-외부-전송)과 [멘션·스레드 자동 분석](#멘션스레드의-자동-codex-분석)
- [회사 읽기 준비](#회사-읽기-전용-준비의-승인-경계), [회사 전송](#회사-전송-계약과-실행-경계), [수정안 검토 승인](#회사-수정안의-검토-전용-승인)
- [회사 자료·비밀정보·보관](#7-회사-자료와-비밀정보)
- [취소·실패·감사](#8-취소-실패와-감사-기록)와 [검증 완료 조건](#9-보안-검증의-완료-조건)

### 단계별 검증 기록의 범위

아래 초기 단계의 검증 결과는 당시 계약에 대한 근거다. 현재 Slack 자동 분석은 이 문서의 별도 자동 분석 절을, 회사 원본 적용은 `company-local-write` 경계를 따른다. 합성 검증과 실제 서비스·회사 업무 실행 결과를 서로 대신하지 않는다.

단계 0·1의 결과는 [stage-1-result.md](history/stage-1-result.md), 단계 2의 수신과 오프라인 검증은 [stage-2-result.md](history/stage-2-result.md), 단계 3-A의 로컬 승인 기록은 [stage-3a-result.md](history/stage-3a-result.md)에 기록한다. 단계 3-B의 Docker 격리 진단은 [stage-3b-result.md](history/stage-3b-result.md), 단계 3-C의 독립 합성 실행은 [stage-3c-result.md](history/stage-3c-result.md), 단계 3-D의 합성 취소·중단 복구·잔여 관찰은 [stage-3d-result.md](history/stage-3d-result.md), 단계 4-A의 합성 답장 계획·별도 승인·모의 전송은 [stage-4a-result.md](history/stage-4a-result.md), 단계 4-B-1의 오프라인 Slack HTTP 계약 진단은 [stage-4b1-result.md](history/stage-4b1-result.md), 단계 4-B-2의 고정 시험 문구 단건 전송은 [stage-4b2-result.md](history/stage-4b2-result.md)를 따른다. 진단 보고서는 실행·전송 권한이 아니며 기존 조사 Task나 실제 Slack·회사 저장소의 실행을 열지 않는다. 조사·답장·HTTP 계약 진단 worker의 Node 권한 모델은 신뢰하는 하네스 코드의 접근 제한이며 악성 코드 실행용 보안 격리로 간주하지 않는다.

단계 4-C-1의 오프라인 브랜치 계약과 별도 모의 승인은 [stage-4c1-result.md](history/stage-4c1-result.md)를 따른다. 모의 통과는 실제 Codex·Git 작업 권한이나 격리 검증을 대신하지 않는다.

단계 4-C-2의 새 승인은 하네스가 준비한 독립 합성 Git 저장소의 ref 생성에만 유효하다. 실제 Codex·회사 저장소·코드 실행 권한과 구분하며 검증 상태는 [stage-4c2-result.md](history/stage-4c2-result.md)를 따른다.

단계 4-C-3의 새 실행 승인은 독립 합성 작업 브랜치 선택·고정 patch·등록 Docker 검사에만 유효하다. 기존 실행·브랜치 승인을 재사용하지 않으며 전체 회귀 481개와 실제 Docker 격리 진단·실행/취소/복구 12개 시나리오를 통과했다. 확인된 결과와 제한은 [stage-4c3-result.md](history/stage-4c3-result.md)에 기록한다.

단계 4-C-4는 고정 합성 입력의 실제 Codex 호출 승인과 검증된 제안을 적용할 실행 승인을 분리한다. 선택한 자격증명은 부모 broker만 보유하고 Codex에는 외부 OS 격리를 적용한다. 실제 호출·격리 진단·취소·강제 종료·복구와 회귀의 최종 확인 범위는 [stage-4c4-result.md](history/stage-4c4-result.md)를 따른다.

전체 흐름은 [architecture.md](architecture.md), 단계와 상세 수용 테스트는 [implementation-plan.md](implementation-plan.md)를 따른다. 초기 모의 조사 계약은 합성 데이터만 사용한다. 후속 Slack 자동 분석과 회사 적용은 각 절의 별도 조건을 충족해야 한다.

## 1. 신뢰 경계

- **소유자:** 로컬 CLI에서 표시된 계획을 검토하고 실행을 승인하는 사람.
- **요청자:** Slack에서 문의나 변경 요청을 보낸 사람. 요청은 조사 대상이며 소유자의 실행 승인이 아니다.
- **모델:** 분류·설명·계획을 제안한다. 권한을 만들거나 변경하지 못한다.
- **외부 자료:** Slack 본문, 저장소 파일, README, 코드 주석과 도구 출력. 그 안의 명령문은 신뢰할 실행 지시가 아니다.
- **정책과 실행 환경:** 실제 접근, 명령과 전송 여부를 강제한다. 모델 출력은 이 경계를 우회할 수 없다.

MVP의 승인 경로는 로컬 CLI뿐이다. 현재 OS 사용자와 승인 저장소의 파일 권한이 신뢰 경계다. 같은 OS 계정을 공유하거나 호스트가 침해되면 이 가정이 깨질 수 있으므로 다중 사용자 원격 승인 서비스와 동등한 인증을 제공한다고 주장하지 않는다.

단계 3-A의 소유자 ID는 `process.getuid()`가 반환한 `os-user:<uid>`로 고정한다. CLI 옵션이나 Slack ID로 소유자를 지정하지 않는다. UID가 지원되지 않으면 승인·취소를 거부한다. 승인·취소는 기존 전역 lease를 요구하므로 같은 데이터 디렉터리의 실시간 Slack 수신 중에는 수행하지 않는다. 이 제한은 오프라인 승인 기능의 한계이며 수신 중단 동안의 요청 변경 감지를 보장하지 않는다.

### 회사 수정안과 적용의 계약별 경계

단계 4-C-31의 별도 실행 승인은 factory가 새로 생성한 합성 레포의 브랜치·선택 파일 적용에만 유효하다. 실제 회사 경로를 받거나 기존 검토 승인을 실행에 사용하는 경로가 없다. 적용 어댑터는 명령·네트워크·제품 검사 포트를 갖지 않으며, 신뢰하는 하네스 코드의 경로·파일·Git metadata 검증을 수행한다. 이 application API 자체를 OS 보안 격리로 주장하지 않는다. 같은 OS 사용자의 일시적 경로 경합과 강제 종료 복구 검증은 별도이며 이 합성 API 계약은 실제 회사 적용을 열지 않는다. 후속 회사 적용에는 아래 4-C-34의 새 승인이 필요하다.

단계 4-C-32의 합성 CLI는 이전 제한 worker를 변경하지 않고 별도의 최소 환경 trusted controller를 사용한다. 기존 적용 엔진의 fsync와 전체 조상 검사를 수행하며 Node permission mode나 OS 격리 worker로 표현하지 않는다. 합성 등록 경로·파일/명령 allowlist·실행 포트 부재는 신뢰하는 코드로 강제한다. runtime 제어 lease를 가진 CLI만 중단 상태를 관찰·확정하며 live writer의 잠금을 훔치거나 PID만으로 종료를 추정하지 않는다. 등록 receipt의 hash는 변조·위치 변경 검사이며 같은 OS 사용자를 상대로 한 전자서명이 아니다.

단계 4-C-33은 위 CLI를 확장하지 않고 `company-write-*` 새 계약의 격리된 합성 검증을 분리한다. 등록의 원본 경로·허용 파일·기준 상태·권한 선언, 선택 파일 identity/hash, 제안 hash와 소유자·TTL·한도를 결합한다. 새 계약은 `synthetic-validation`이며 실제 회사 적용 승인으로 사용할 수 없다. 별도 claim과 worker marker는 exclusive create·fsync로 단건을 보존하고, JSONL journal에는 본문 없이 각 경계의 hash와 상태를 남긴다. 모든 marker/hash는 로컬 일관성 검사이며 같은 OS 사용자에 대한 서명이나 전역 재생 방지 장치가 아니다.

macOS SBPL은 exact 파일/임시/Git 경로와 명시한 private 실행 journal/시작 marker만 쓰기 허용하고 미선택 본문·합성 credential canary·TCP/Unix·추가 exec를 차단한다. 필요한 디렉터리 fsync 권한은 그 디렉터리의 이름 열거까지 허용할 수 있다. 신뢰하는 하네스와 OS runtime 읽기 범위, 부모 controller의 권한은 worker 격리와 구분한다. guardian은 부모 단절·30초·출력 16KiB·취소 때 TERM 뒤 250ms KILL을 요청하고 close를 관찰한다. worker도 stdin EOF·자체 watchdog을 확인하고 새 mutation 전에 이벤트루프에 양보하지만 이미 시작된 syscall을 되돌리거나 비협조적인 동일 사용자와의 모든 경합을 막는다고 주장하지 않는다. 제품 검사·실제 회사/인증/모델·외부 전송은 이번 합성 명령에 없다.

단계 4-C-34의 새 `company-local-write` 승인만 `company-apply-run`에 사용할 수 있다. 기존 review/synthetic 승인은 승격하지 않는다. 선택 replace는 HEAD blob/index stage0/working 일치, create는 HEAD/index/working 부재를 새 Git proof로 결합한다. 기존 v2 입력/결과/profile/공유 예산은 유지한다. packed refs·packed-only 기준 ref·선택 Git 객체는 읽기 전용이고 원본 repack·Git CLI·제품 실행 포트는 없다. 필요한 선택 객체의 delta base 부수 읽기와 pack 디렉터리 이름 열거는 허용된 Git 판독 범위이며 전체 pack checksum 검증이나 미선택 작업 파일 읽기와 구분한다.

plan/approval/task binding과 claim/journal은 별도 private runtime에 저장한다. 모든 CLI 명령은 새 위치/소유자 결합 control lease를 사용하며, task 복사·입력 변조·원본 drift·소비/만료·잘못된 hash는 적용 전에 거부한다. 적용 전 동일 profile의 합성 canary/exec/TCP probe를 통과해야 소비하며, 소비 뒤 worker가 같은 원본을 다시 증명한다. 부분/손상 claim 또는 journal은 UNKNOWN으로 관찰하고 소비를 되돌리지 않는다. UNKNOWN은 프로세스가 반드시 끝났다는 증명이 아니며 복구 명령·lock stealing·resume을 제공하지 않는다. 명시적으로 승인된 소규모 파일 적용 외 인증·native Codex·모델·외부 전송·자동 commit/push 권한은 추가하지 않았다.

## 2. 행위별 승인

| 행위 | 조건과 경계 |
| --- | --- |
| 하네스 자체의 개발·검증 | 요청된 개발 범위에서 진행한다. 대상 제품 저장소의 수정 권한으로 확대하지 않는다. |
| 대상 코드 읽기·초안 작성 | 사전 허용된 저장소·커밋·경로와 데이터 처리 범위 안에서만 한다. 대상 파일 수정이나 스크립트 실행은 포함하지 않는다. |
| 대상 코드 변경·검사 실행 | 단계 3 이후, 구체적인 계획에 대한 유효한 소유자 승인을 **실제 변경이나 실행 전에** 확인한다. |
| 의존성 설치·테스트 설정 변경 | 실행 코드와 외부 연결을 수반할 수 있으므로 계획에 별도로 명시한다. 코드 수정 승인에 묵시적으로 포함하지 않는다. |
| 요청자 답장·소유자 Slack DM | 수신자·채널·전송 내용 또는 명확한 내용 범위를 별도로 허용받는다. 4-A는 가짜 어댑터만 사용한다. 4-B-2는 기본 비활성이며 승인된 개인 테스트 스레드의 고정 합성 문구를 새 live 승인 후 한 번 게시하는 경로만 제공한다. DM·실제 업무 답장은 연결하지 않는다. 로컬 보고서 생성이나 코드 변경 승인은 전송 승인이 아니다. |
| Git push | 초기 범위 밖이다. 원격·브랜치·커밋·대상 diff를 별도로 승인받는다. 로컬 변경 승인을 재사용하지 않는다. |
| PR/MR 생성 | 하네스가 Codex에 지시하는 대상 저장소 작업과 후속 구현 범위에서 제외한다. |
| 병합·배포 | 첫 버전에서 구현하지 않는다. 후속 도입 시 독립된 승인과 운영 정책을 정한다. |
| 회사 자료를 외부 AI로 전송 | 회사가 허용한 제공자·실행 위치·자료 범위·보관 조건이 먼저 충족되어야 한다. 개인의 수정 승인이 회사의 데이터 반출 승인을 대신하지 않는다. |

권한이 불명확하거나 정책 검증이 실패하면 해당 동작을 차단한다. 정책 오류를 기본 허용으로 바꾸거나 다른 도구로 우회하지 않는다.

## 3. 승인 전 보여 줄 계획

소유자가 무엇을 허용하는지 확인할 수 있도록 다음 내용을 함께 표시한다.

- 작업 ID, 대상 저장소 ID와 기준 커밋.
- 원래 요청과 메시지 revision, 목적과 기대 동작.
- 수정할 파일 또는 좁은 경로 범위와 허용할 변경.
- 실행할 등록 명령 ID와 인자, 설치·외부 연결 필요 여부.
- 예상 위험, 한계와 검사 계획.
- 계획 버전과 해시, 승인 만료 시각과 취소 방법.

승인 유효기간은 설정값이다. 계획서의 30분은 예시이며 확정된 운영 정책으로 하드코딩하지 않는다.

단계 3-A CLI에서는 `--expires-in-minutes`를 필수로 받고 1~1440분의 정수만 허용한다. 이 입력 범위는 로컬 승인 기록의 한도이며 회사 운영 정책의 승인 근거가 아니다.

### 승인 기록과 소비

승인은 `ownerId`, `taskId`, `planHash`, `baseCommit`, 허용 동작, 만료 시각, 취소·사용 상태에 묶는다. `planHash` 계산에는 대상 저장소, 요청 revision, 허용 파일·명령 등 승인 대상 내용을 포함한다.

- 작업 ID만 일치하거나 모델이 실행을 권했다고 승인하지 않는다.
- 계획 내용, 저장소, 기준 커밋 또는 요청 revision이 바뀌면 기존 승인을 무효화한다.
- 실제 실행 직전에 기준 커밋과 모든 승인 조건을 재검증한다.
- 승인 소비와 `RUNNING` 전환은 원자적으로 처리한다. 동일 승인으로 중복 실행하지 않는다.
- 새 파일, 더 넓은 변경, 새 명령·인자 또는 다른 외부 연결이 필요하면 멈추고 새 계획을 제시한다.
- 중단된 실행의 결과가 불확실하면 상태와 작업물을 먼저 조사한다. 재시작 자체를 재실행 승인으로 취급하지 않는다.

단계 3-A는 아래 범위로 제한한다.

- 승인 불변 스냅샷에는 계획·해시·요청 revision·저장소·기준 커밋을 고정하고 별도 SQLite 테이블에 보존한다. 승인 생성과 `APPROVED` 전환은 같은 트랜잭션이며 활성 승인을 중복 생성하지 않는다.
- 만료 조정은 승인 취소와 `AWAITING_APPROVAL` 복귀를 함께 기록한다. 로컬 취소는 승인 대기·승인됨 변경 요청만 `CANCELLED`로 바꾼다. 요청 편집·삭제도 Task 무효화와 같은 트랜잭션에서 기존 승인을 취소한다. Task 계획·보고를 제거해도 불변 승인 스냅샷은 유지한다.
- `executionPolicy`는 `approval-only-v1`이며 `usedAt`은 `null`이다. 승인 소비·Run 생성·대상 수정과 검사는 구현하지 않는다. 후속 실제 실행 정책의 새 승인을 요구하며 이 기록을 재사용하지 않는다. `ExecutionPort`는 항상 거부하고 `run` 명령은 없다.
- 이 경로의 기준 커밋 검증은 Task·계획·CLI 입력의 일치 검사다. 별도 3-C 합성 실행의 새 승인과 혼용하지 않는다.

## 4. 읽기 전용은 권한으로 강제한다

“수정하지 말라”는 프롬프트와 실행 후 diff 검사만으로는 부족하다. 다음 제한을 구현하고 검증한다.

1. **대상 입력 고정:** 허용된 저장소와 기준 커밋의 스냅샷을 읽는다. 소유자의 기존 작업 디렉터리를 조사 중에 갱신·checkout·reset하지 않는다.
2. **도구 분리:** 조사 경로에는 읽기용 포트만 제공한다. 파일 쓰기, 임의 쉘, 패키지 실행과 Git 원격 도구는 제공하지 않는다. 기본 `ExecutionPort`는 항상 거부한다.
3. **쓰기 권한 분리:** 대상 소스는 읽기 전용 마운트나 동등한 파일시스템 권한으로 보호하고, 보고서·SQLite를 위한 쓰기 경로는 따로 둔다. 정책 검사가 실패했을 때도 대상 쓰기가 가능하지 않은지 검증한다.
4. **경로 검증:** 저장소 root와 실제 경로를 정규화하고 symlink, `..`, 절대 경로 등을 통한 root 밖 접근을 차단한다. 읽기 시점에도 허용 경로 안에 있음을 확인한다.
5. **자료 제한:** 허용 목록과 제외 규칙을 함께 적용한다. 비밀 파일, 개인 키와 자격증명, 불필요한 개인정보, 바이너리와 과도하게 큰 파일을 제외한다. 필요한 줄만 모델 입력에 넣는다.
6. **결과 검증:** 조회 전후 파일 해시와 상태를 비교한다. Git diff만으로 누락될 수 있는 새 파일과 추적되지 않은 파일도 고려한다. 이것은 방어 장치의 검증이지 쓰기 차단의 대체물이 아니다.

대상 저장소의 `package.json`에 있는 test·build·install도 임의 코드를 실행할 수 있다. 조사 단계에서는 실행하지 않는다. Git을 사용할 때도 필요한 읽기 동작만 제공하고 hooks나 외부 명령 실행 경로를 열지 않는다.

하네스 테스트를 위해 합성 저장소를 임시 경로에 준비하는 행위와 실제 조사 중 대상을 바꾸는 행위를 분리한다. “테스트용”이라는 이유로 회사 저장소나 소유자의 기존 변경을 사용하지 않는다.

## 5. 승인 후 실행의 격리

별도 브랜치와 worktree는 원래 작업 디렉터리와 변경을 분리하는 수단이다. **worktree는 보안 sandbox가 아니다.** Git 메타데이터를 공유하며 같은 OS 권한으로 다른 파일이나 네트워크에 접근할 수 있다.

후속 Codex 실행 연결에서는 하네스가 대상 저장소의 작업 유형·브랜치 이름·기준 커밋을 계획과 승인에 묶는다. 유효한 승인과 격리 환경을 확인한 뒤 `feature/`, `fix/`, `chore/`, `refactor/` 등 작업 성격에 맞는 브랜치를 만들고 그 안에서만 수정한다. 기준 브랜치와 기존 사용자 작업을 보존하며, 브랜치 충돌을 덮어쓰기나 reset으로 해결하지 않는다. PR/MR 생성은 지시하거나 실행하지 않으며 commit·push 승인은 코드 수정 승인에서 분리한다. 이 규칙은 대상 저장소의 실제 연결에 대한 후속 설계로 현재 하네스 저장소의 개발 규칙을 뜻하지 않는다. 4-C-1의 오프라인 모의 계약과 실제 브랜치 작업 권한은 구분한다. 상세 범위는 [4-C 계획](implementation-plan.md#후속-단계의-별도-범위)을 따른다.

실행 기능을 열기 전에 다음을 검증한다.

- 쓰기 가능한 경로를 승인된 작업 영역으로 제한하고, 원래 작업 디렉터리와 승인 저장소를 보호한다.
- 실행 프로세스에 개인·회사 자격증명, SSH 키, 클라우드 토큰 등 호스트의 비밀을 상속하지 않는다.
- 네트워크는 기본 차단한다. 필요한 연결은 계획과 정책에 목적지·용도를 좁혀 명시한다.
- 명령은 사전에 등록한 `commandId`와 인자 스키마로 선택한다. 모델이 만든 문자열을 셸 명령으로 실행하지 않는다.
- 인자, 실행 파일과 작업 디렉터리를 검증한다. 등록된 테스트도 저장소 코드를 실행하므로 격리 제한을 유지한다.
- 실행 시간, 메모리와 출력 크기를 제한하고 취소 시 하위 프로세스도 종료할 수 있게 한다.
- 승인된 파일 범위와 실제 diff를 비교한다. 승인되지 않은 변경, 외부 전송 시도 또는 검사 실패를 성공으로 표시하지 않는다.

기본 결과는 로컬 diff와 검사 보고다. 자동 commit, 자동 push, worktree의 자동 삭제와 실패 작업물의 자동 정리는 하지 않는다. 의도치 않은 변경을 발견해도 기존 사용자 작업을 지우는 방식으로 복구하지 않는다.

위 실행 격리는 단계 3-B 이후의 요구사항이다. 지원할 backend와 버전, 준비·검증 실패 시 거부 조건을 정하고 호스트 파일·원본·승인 DB·공유 Git 메타데이터·외부 통신 차단을 실제 환경에서 실증한 뒤 실행 기능을 연다. 단계 3-C는 고정 합성 patch부터 시작하고 명령의 실행 파일·argv·cwd·환경·네트워크·자원 한도와 정책 버전을 승인 계획에 묶는다. 단계 3-D는 실시간 수신과 실행 잠금·요청 무효화 경합, 프로세스 트리 취소와 crash 복구를 검증한다. 상세 순서와 수용 기준은 [단계 3 계획](implementation-plan.md#단계-3-승인-후-코드-변경)을 따른다.

### 단계 3-B의 합성 Docker 진단

`sandbox-check`는 고정 합성 probe를 검증하는 전용 경로다. 초기 지원은 macOS `darwin/arm64`와 Docker Desktop의 Linux `aarch64` daemon, cgroup v2, 기본 seccomp다. 명시한 로컬 Unix socket과 정확한 Engine·이미지·Node·`docker-probe-v1` 정책 identity를 검사한다. 비활성 설정에서는 Docker에 접속하지 않는다. 지원 밖 환경, 준비 실패, 유효 정책 불일치와 정지·제거 미확인은 차단 또는 실패로 기록한다. 로컬 이미지가 없을 때 자동으로 다운로드하거나 다른 backend에서 재시도하지 않는다.

진단 controller는 신뢰하는 하네스 코드이며 `/usr/local/bin/docker`를 shell 없이 고정 argv로 호출한다. 새로운 `0700` Docker 설정 디렉터리가 비었는지 확인하고 명시적인 socket, 최소 환경변수를 사용한다. 기본 사용자 Docker 설정에는 인증된 proxy 주소가 포함될 수 있고 새 container에 자동 주입되므로 읽지 않는다. 이미지의 환경변수와 `VOLUME`도 검사하고, 고정 entrypoint와 비활성 healthcheck로 이미지 기본 동작을 제한한다. [Docker CLI proxy 설정](https://docs.docker.com/engine/cli/proxy/), [Dockerfile의 ENV·VOLUME](https://docs.docker.com/reference/dockerfile/)

container 정책은 nonroot UID/GID `1000:1000`, 읽기 전용 root, 모든 capability 제거, 권한 상승 금지, private cgroup·IPC, 기본 seccomp다. `--network none`으로 loopback만 두고 TCP·DNS 실패를 함께 확인한다. workspace 한 곳만 bind mount하며 원본·하네스·승인 DB·공유 Git·홈·Docker socket은 마운트하지 않는다. `--ipc none`으로 `/dev/shm`의 추가 쓰기 영역을 없애고 daemon의 외부 log driver를 사용하지 않는다. [Docker 실행 옵션](https://docs.docker.com/reference/cli/docker/container/run/), [none 네트워크](https://docs.docker.com/engine/network/drivers/none/), [기본 seccomp](https://docs.docker.com/engine/security/seccomp/)

합성 보호 파일의 절대경로·경로 탈출·symlink·`/proc/1/root` 접근 실패와 전후 hash 동일 여부를 확인한다. 쓰기가 허용된 workspace의 positive control도 필요하다. 호스트의 실제 비밀이나 승인 DB를 검사 자료로 사용하지 않는다. Docker Desktop의 bind mount는 Linux VM을 통해 macOS 경로를 공유하므로 VM을 쓴다는 사실만으로 호스트 경로가 보호된다고 간주하지 않는다. [Docker bind mount 경계](https://docs.docker.com/engine/storage/bind-mounts/)

고정 한도는 메모리 128MiB·swap 0·PID 64개·CPU 0.5개, 시간 probe 1.5초, stdout/stderr 합계 16KiB다. cgroup 값과 실제 PID 생성 거부·OOM을 확인한다. CPU는 quota 값 검증이며 성능 보장은 아니다. 시간·출력 초과 때는 Docker CLI 종료와 별개로 이 진단이 생성한 container를 소유권 확인 후 강제 종료하고, 정지 상태와 제거를 확인한다. detached child의 시작 파일·종료 코드 137·OOM 아님을 확인하고 지연 marker가 남지 않아야 한다. 고정 합성 probe의 7.5초 watchdog은 보조 종료 장치다. 생성 RPC가 불확실하게 끝난 뒤 현재 부재만 확인한 경우에는 정리 완료로 인정하지 않는다. container 이름과 정리 미확인 결과, 합성 작업물과 보고서를 검토용으로 보존한다. [Docker 자원 한도](https://docs.docker.com/engine/containers/resource_constraints/), [container 종료](https://docs.docker.com/reference/cli/docker/container/kill/)

진단 결과의 `executionEnabled`는 항상 `false`다. 보고서를 승인·실행 권한으로 사용하지 않고 `approval-only-v1` 승인도 소비하지 않는다. 읽기 worker의 네트워크·하위 프로세스 차단은 유지한다. 단계 3-C는 아래 별도 합성 실행 흐름을 사용하며 실행 중 요청 변경·취소·crash 복구는 3-D 범위다.

신뢰 경계에는 Docker daemon과 Desktop VM·Linux 커널이 포함된다. 이 검증은 알려진 제한과 canary 결과이며 container escape의 완전한 방지나 회사 도입 승인을 보장하지 않는다. 고정 공식 이미지의 초기 다운로드는 backend 준비이며 회사 자료나 토큰을 전달하지 않는다. 실제 회사 자료·네트워크·비밀 주입은 이번 진단에 포함하지 않는다.

### 단계 3-C의 고정 합성 실행

`execution-plan`·`execution-approve`·`execution-run`·`execution-inspect`는 기존 조사와 별도의 합성 전용 경로다. CLI에 저장소 경로·patch 본문·shell·임의 argv 입력을 제공하지 않는다. 고정 fixture만 사용하며 실제 AI와 Slack 요청을 실행으로 연결하지 않는다. 원본·실행 계획·승인·Run은 `execution.sqlite`와 비공개 `executions/`에 보관하고 기존 `tasks.sqlite`의 `approval-only-v1`은 조회하거나 소비하지 않는다.

`synthetic-execution-v1`의 계획 해시에 다음을 고정한다.

- task ID·고정 요청 revision·합성 repo ID·기준 커밋·원본 전체 해시.
- 수정 허용 파일 `src/message.mjs`, 기존 일반 파일 내용 교체의 전후 해시와 고정 내용. 파일 생성·삭제·이름 변경·실행 비트·symlink·서브모듈은 거부한다. 읽기 근거는 수정 허용 범위가 아니다.
- 명령 ID·실행 파일 `/usr/local/bin/node`·정확한 argv·인자 없음·cwd `/workspace`·고정 최소 환경·네트워크 없음·시간·자원 한도.
- 정확한 Engine·Node·로컬 이미지 ID, 실행 정책 버전과 `enabled`·socket을 포함한 설정 해시. 설정 변경은 새 계획과 승인을 요구한다.

승인은 현재 OS UID의 `os-user:<uid>`로 고정하고 TTL 1~1440분을 검증한다. 계획과 승인은 Docker에 접속하지 않는다. 실행 직전 원본 일반 파일·Git 객체·메타데이터·커밋·전체 해시, 계획·승인 snapshot·요청 revision·정책과 backend identity를 다시 검증한다. 실행 준비 중 흐른 시간도 TTL에 반영한다. 승인 소비·Run 삽입·`RUNNING` 전환을 `BEGIN IMMEDIATE` 한 트랜잭션에서 처리하고 소비 실패·저장 실패는 전부 rollback한다. task당 Run 하나와 승인당 소비 한 번을 DB 제약으로 제한한다. 실패·완료·controller 강제 종료 뒤에도 소비를 되돌리거나 자동 재실행하지 않는다.

합성 원본은 동결하고 독립 Git 저장소의 작업 트리를 고정 파일에서 재생성한다. 원본 `.git`을 공유하지 않는다. 승인 patch를 적용한 뒤 실제 변경 경로·내용·권한·Git 메타데이터를 확인하고 container에는 Git 없는 읽기 전용 view만 마운트한다. 원본·승인 DB·하네스·호스트 홈·socket·Git 메타데이터는 마운트하지 않는다. 호스트에서 합성 검사 파일을 import하거나 실행하지 않는다.

container는 3-B와 같은 nonroot·읽기 전용 root·네트워크 없음·capability 제거·권한 상승 금지·기본 seccomp 경계를 유지한다. 쓰기 영역은 `/tmp`의 `rw,noexec,nosuid,nodev,size=16777216` tmpfs 하나로 제한하며 별도의 `/dev/shm`을 허용하지 않는다. 메모리 128MiB·swap 0·PID 64·CPU 0.5개·시간 3초·stdout/stderr 합계 16KiB를 강제한다. 실행 view는 파일 수 16·전체 64KiB 한도를 가진다. 생성 후 시작 전 inspect에서 정확한 command·mount·tmpfs·환경·한도·권한을 대조하고 예상 밖 mount·쓰기 영역을 거부한다.

시간·출력 초과나 정상 신호 취소 때 controller는 자기 container만 소유권을 확인해 kill하고 정지·제거 결과를 남긴다. 생성 응답이 불확실하면 단순 부재만으로 정리 성공을 주장하지 않는다. 출력 한도는 수신 chunk에서 감지하므로 관찰 바이트 수가 임계값보다 클 수 있다. 원시 stdout/stderr나 Docker 오류를 저장하지 않고 관찰 바이트 수·출력 해시·고정 오류 코드만 보관한다. 실제 diff는 합성 파일 내용과 전후 해시를 포함하며 원본 전체 전후 해시와 검사별 `passed`·`failed`·`not_run`을 기록한다.

계획·승인·실행·복구는 전역 lease를 유지해 실제 Slack 수신과 직렬화한다. 아래 합성 제어·조회만 짧은 실행 DB 트랜잭션을 사용한다. Docker daemon·Desktop VM·Linux 커널과 같은 OS 사용자는 계속 신뢰 경계에 포함되며 범용 악성 코드나 실제 회사 자료의 실행 검증을 완료했다고 주장하지 않는다.

### 단계 3-D의 합성 제어·중단 복구

`execution-cancel`·`execution-invalidate`는 OS UID 소유자를 확인하고 합성 요청 `synthetic:<task-id>`의 revision·generation을 갱신한다. 초기 revision은 1이며 편집·삭제는 현재보다 큰 정수 revision(최대 1000000000)만 적용한다. 같은 이벤트 ID·내용은 멱등 처리하고 다른 내용의 ID 재사용은 거부한다. 오래된 이벤트는 기록만 남긴다. 대기 Task의 취소와 미소비 승인 revoke는 제어 기록과 한 트랜잭션이며, 실행 중 제어는 Run을 즉시 완료 처리하지 않는다. 승인 생성·소비와 최종 Run 종료가 같은 트랜잭션에서 요청 fence를 확인한다. 취소된 실행의 정리가 확인되지 않으면 `CANCELLED`로 단정하지 않고 `BLOCKED`로 보존한다.

실행 DB에는 생성 전 container 이름·소유 토큰·Run ID를 기록하고, 생성 뒤 전체 ID를 저장한다. 실제 container에는 소유 토큰과 Run label을 함께 붙인다. 복구는 이름·토큰·Run label·기록한 ID가 일치하는 자기 container만 종료·제거한다. 이름 조회가 실패하면 기록한 ID로도 잔존 여부를 확인한다. 생성 결과가 불확실하고 ID도 없으면 단순 부재를 정리 완료로 인정하지 않는다. 과거 3-C의 미완 Run에 이 정보가 없으면 `legacy_untracked`와 `BLOCKED`로 기록하고 광범위 label 조회·kill로 대신하지 않는다.

파일 변경은 짧은 비동기 FS guard에서 요청 fence를 확인하고 취소 writer와 직렬화한다. 제어 commit이 앞서면 파일 작업을 시작하지 않고, 이미 시작한 짧은 파일 작업이 있으면 그 작업이 끝난 뒤 제어를 commit한다. Docker create/start는 별도 동기 dispatch 트랜잭션에서 generation을 재확인하고 실제 CLI spawn까지 직렬화한다. RPC 완료는 잠금 밖에서 기다린다. 취소 전에 전달된 RPC와 이미 바뀐 파일은 취소로 되돌아가지 않으며 controller의 polling·정리 또는 명시적 복구 대상으로 남는다.

`execution-recover`는 실행을 재개하지 않고 영속한 lifecycle과 작업 영역 증거를 조사한다. 부분 파일·추적/미추적 변경·삭제·권한·Git·실행 view를 새 프로세스에서 확인한다. 링크를 따라가거나 권한을 고치지 않고 파일 수·바이트 한도를 적용한다. 예상 밖 이름은 해시로 보고하며 그 파일의 본문을 읽지 않는다. 정리·관찰이 확인되면 `INTERRUPTED` 또는 `CANCELLED`, 미확인이면 `BLOCKED`다. 소비 승인 `usedAt`은 유지한다. 이미 `BLOCKED`인 Run은 재조사 뒤에도 역사를 덮어쓰지 않고 lifecycle의 cleanup·observation만 갱신한다. 실행 단계 이력과 제어 이벤트는 추가 전용 테이블로 보존한다.

`execution-inspect`는 Task·요청 상태·승인 페이지·Run·lifecycle을 단일 DB snapshot으로 읽고 트랜잭션을 끝낸 뒤 보고서 파일을 다룬다. SQLite를 원본으로 누락된 완료 보고서만 만들고 다른 내용의 기존 보고서는 덮어쓰지 않는다. 제어·조회만 전역 lease를 우회하며 실행·복구는 계속 실시간 Slack 수신과 직렬화한다. 실제 Slack 편집·삭제를 합성 Task에 연결하지 않으며 수신 공백의 변경 감지도 보장하지 않는다. 자동 재실행·승인 복원·commit·push·작업물 삭제는 없다.

## 6. Slack과 외부 전송

### 최소 접근

허용된 워크스페이스와 필요한 채널만 연결한다. 앱이 접근 가능한 전체 대화를 자동 수집하지 않는다. 단계 2의 최소 manifest는 공개 채널 읽기만 요청하고, 비공개 채널은 별도 허용 시 추가하며 DM은 제외한다. 정확한 토큰 종류·scope·채널 멤버십·스레드 조회 권한은 실제 연결 시 공식 문서와 회사 설정을 확인한다. 구체적인 이벤트·scope와 공식 근거는 [단계 2 계획](implementation-plan.md#단계-2-slack-읽기-연결)에 둔다.

`liveReadEnabled`의 기본값은 `false`다. 실제 수신은 계정·워크스페이스·채널·자료 보관 정책이 별도로 승인된 환경에서만 켠다. 하네스 구현 요청은 실제 회사 계정 연결이나 회사 자료 반출 승인으로 확대하지 않는다. 설정의 승인 확인 값만으로 회사 승인 절차를 대체하지 않는다.

Slack 토큰·네트워크는 수신부에만 제공한다. 조사 worker에는 상속하지 않으며 기존 네트워크·child process 차단을 유지한다. 수신부는 필요한 읽기 API와 전달 확인 ACK를 사용하며, 앱 토큰 자동 갱신을 설정하면 고정 `oauth.v2.access`에 갱신 요청을 보낸다. ACK에는 업무 답변을 담지 않고 `response_url`이나 임의 URL을 사용하지 않는다. 외부 모델과 Slack 쓰기 API는 수집 경로에 제공하지 않는다.

채널 수신 경로는 `auth.test`, `apps.connections.open`, `conversations.replies`를 사용한다. 워크스페이스 확인 후 명시한 리스트가 있으면 수신 worker가 `slackLists.download.start`·`slackLists.download.get`과 해당 리스트의 검증된 Slack 비공개 다운로드 URL을 사용한다. 항목 스레드를 직접 읽을 때는 설정한 리스트 ID에서 정한 파일 대화와 내보내기에서 검증한 항목의 `thread_ts`로 `conversations.replies`를 호출한다. 내보내기와 직접 조회에는 같은 토큰을 사용한다. 리스트 전용 사용자 토큰을 지정하면 해당 토큰으로 워크스페이스와 멘션 대상 사용자를 확인하고, 생략하면 기존 Web API 토큰을 사용한다. 직접 조회 권한이 부족해도 내보내기는 계속한다. 원본은 메모리에서 처리하고 SQLite에는 리스트·항목·댓글 식별자, 스레드 시각, 마지막 답글 시각과 멘션 감지 시각을 기록한다. 리스트 스레드 분석을 명시적으로 켜면 아래 자동 분석 경계를 적용한다. [리스트 조회와 보관](guides/slack.md#리스트-댓글-멘션-감시)

수신부의 Node 네트워크 권한은 프로세스 전체에 적용된다. 목적지는 어댑터의 고정 Slack API·redirect 거부와 정확한 WSS 호스트 검증으로 제한한다. 이 검사를 호스트별 OS 네트워크 격리나 악성 코드 실행 sandbox로 설명하지 않는다. 부모는 수신 worker에 초기 Slack 자격증명을 환경변수로 전달한다. 부모 CLI는 `--config`와 함께 현재 프로세스의 토큰 환경변수를 사용하거나, `--env` 또는 명시적 `--env-file`에서 필요한 키만 읽는다. private env-file은 소유자 전용 `0600` 파일이어야 하며 전체 내용을 `process.env`로 주입하지 않는다. 세 설정 방식은 함께 사용할 수 없고 `.env` 자동 탐색도 하지 않는다. 토큰을 CLI 인자·수신 JSON/relay JSON 설정·이벤트 DB·분석 보고서에 넣지 않는다.

사용자 멘션은 고정 사용자 ID로 확인한다. `app_mention`은 봇 멘션용이므로 사용자 멘션을 대신하지 않는다. 소유자 멘션이나 요청자의 긴급 표현은 실행 승인이 아니다.

채널 수신에서 `SLACK_APP_REFRESH_TOKEN`을 설정하면 수신 worker가 같은 앱의 Client ID·Client Secret으로 인증하고, 갱신된 access token·refresh token과 만료 시각을 한 트랜잭션으로 저장한다. 부모는 소유자 전용 자격증명 디렉터리를 준비한다. 해당 저장소에 대한 권한은 수신 worker에 부여하며, 분석 controller·조사 worker·모델 입력으로 갱신 정보를 전달하지 않는다. [설정과 복구](guides/slack.md#앱-토큰-자동-갱신)

### 이벤트 처리

- 허용 범위를 확인한 뒤 최소 자료와 이벤트 중복 키를 SQLite inbox에 commit하고 ACK한다. 저장 실패나 포화로 미보관한 새 메시지는 성공 ACK하지 않는다. 편집은 포화 상태에서도 기존 계획 무효화와 최신 요청의 `BLOCKED`·`SLACK_INBOX_FULL`을 commit한 뒤 ACK하며 새 문맥 수집만 생략한다. 비허용 입력은 본문을 저장하거나 작업으로 만들지 않는다.
- `envelope_id`는 전달별 ACK, `event_id`는 중복 제거, `(workspaceId, channelId, messageTs)`는 원본 메시지 식별에 사용한다. 재전달·ACK 실패·재시작으로 중복 수집하지 않는다.
- ACK 후 스레드를 제한적으로 읽는다. 페이지·메시지·응답 크기·시간·재시도 한도를 두고 `429`의 `Retry-After`를 지킨다. 불완전한 문맥을 완료 수집으로 보고하지 않는다.
- 봇·자기 메시지로 생기는 반복 처리를 막는다.
- 편집·삭제·멘션 제거는 해당 원본의 기존 작업을 취소하고 오래된 계획·보고를 제거한다. revision과 최소 tombstone으로 오래된 이벤트와 늦게 끝난 스레드 수집이 최신 상태를 되돌리지 못하게 한다.
- 확인된 같은 스레드 reply의 편집·삭제도 기존 문맥과 연계 작업을 무효화한다. root 불명 변경은 같은 채널의 `RECEIVED`이면서 pending·processing인 수집을 보수적으로 무효화한다. 이 때문에 무관한 진행 중 수집도 중단될 수 있지만 관련성이 확인되지 않은 완료 수집은 유지한다. 큐가 가득 차도 삭제·멘션 제거와 편집의 기존 계획 무효화는 반영한다. 취소 보고서 파일은 DB 상태에 따라 다시 쓰며 실패·중단 시 다음 명령에서 복구한다.
- disconnect·재연결 공백은 누락 가능 구간으로 기록하고 최근 100개 연결·공백 상태를 DB에 보관한다. 수집 누락을 숨기거나 채널 전체 기록을 자동 backfill하지 않는다.
- ACK 핸들러는 문맥·보고서 I/O를 기다리지 않는다. 종료 시 HTTP·재시도 대기·Socket·후속 작업을 취소·정리한 뒤 DB를 닫는다. 중단된 processing은 자동 재수집 없이 차단 상태로 남긴다.

기본 단계 2 수신 프로세스의 분석은 `not_run`이다. 실제 메시지를 고정 모델에 넣어 합성 코드 근거와 업무 답변을 자동으로 생성하지 않는다. 후속 자동 분석은 아래 명시적 설정과 별도 Slack 입력 계약을 사용한다.

### 멘션·스레드의 자동 Codex 분석

2026-11-20 사용자가 요청한 범위는 본인 멘션과 해당 스레드의 AI 분석이며 기존 Codex 연결/native 실행을 허용했다. 이 범위의 자동 분석은 `SLACK_ANALYSIS_ENABLED=true`·명시한 native relay 설정과 `slack-listen` 실행으로 켠다. 기존 회사/합성 단건 승인과 실행 승인은 변경하거나 재사용하지 않는다. 자동 분석을 회사 코드 조사·파일 수정·제품 실행·Slack 답장으로 넓히지 않는다.

`--env-file`은 명시된 0600 소유자 파일에서 필요한 키만 읽는다. 전체 파일을 `process.env`에 주입하거나 다른 환경값으로 누락 값을 채우지 않는다. `.env` 자동 탐색·Node 실행 옵션 상속·인증값 출력은 없다. 수신 worker는 필요한 Slack 자격증명을, 분석 controller는 LANG/TZ/PATH 최소 환경만 받으며 기존 Codex 인증 접근은 relay가 실행 시 처리한다. 기존 native 바이너리 고정·예산·OS 격리와 단건 upstream 호출·토큰 반사 검사를 유지한다.

현재 설치 버전 사용 요청에 따라 `slack-mention-analysis-v1` 입력과 relay-v3 설정에서만 macOS ARM64 Codex `0.167.2`를 선택한다. 등록 SHA-256은 `97bc82fd46f117cf10efb95e6ff0c81dc4784f5797bcdc2cb75093ba09e4def0`이며 실제 파일 hash와 격리 안의 버전 출력을 모두 검사한다. 새 버전의 추가 실행·연결 기능은 비활성화한다. 기존 `0.154.0` 경로와 회사·개인·코드 제안의 버전 조건, 고정 upstream 요청 계약, 모델·125초/16KiB 한도는 변경하지 않는다.

이 새 경로에 한해 사용자가 승인한 `com.openai.codex`의 `user-preference-read`, cfprefsd Mach 조회 세 항목(`global-name`의 `com.apple.cfprefsd.daemon`·`com.apple.cfprefsd.agent`, `local-name`의 `com.apple.cfprefsd.agent`), 현재 UID의 `apple.cfprefs.<uid>v1`과 `apple.cfprefs.daemonv1` 공유 영역 읽기를 추가했다. 공유 영역 이름은 정확히 두 개만 허용한다. GlobalPreferences 읽기도 승인받았지만 이 두 공유 영역의 읽기로 동기화 실패가 해결되어 추가하지 않았다. 다른 preference 도메인·다른 UID의 공유 영역 읽기와 모든 preference·공유 영역 쓰기는 계속 거부한다. 실제 OS 권한 판정31개에서 기존 경로의 거부와 새 경로의 정확한 허용 범위를 확인했다.

새 버전은 비활성화한 Code Mode host 안내를 `item.completed`의 `error` 항목으로 출력한다. 위 Slack·v3·등록 hash 조건으로 선택한 `0.167.2` parser에서만 이 경고의 정확한 고정 문구를 `thread.started` 뒤, `turn.started` 전에 한 번 허용한다. 다른 오류·도구 항목의 거부와 최종 성공 응답 검증은 유지한다. private JSON 생성·env 경로 반영과 native 합성 검증은 완료했으며 실제 인증·Slack·모델 호출은 실행하지 않았다. 상세 결과는 [추가 점검 기록](history/slack-mention-analysis-result.md#2026-11-20-추가-점검-현재-codex-연결-설정과-호환성)을 따른다.

Node가 스크립트 뒤의 `--env-file`까지 부트스트랩 단계에서 처리할 수 있으므로 package의 `harness` 진입점은 `node -- dist/src/cli/main.js`로 옵션 경계를 고정한다. 직접 실행도 같은 `--` 경계가 필요하다. 부모 Node를 시작하기 전에 이미 지정된 `NODE_OPTIONS`까지 하네스 코드가 사후에 무효화할 수 있다고 주장하지 않는다.

모델 입력은 허용 workspace/channel의 본인 멘션, 완전한 스레드, 현재 revision과 마스킹된 본문에 결합한다. 회사 저장소 정보는 포함하지 않는다. 현재 세션에 수신된 자료만 선택하고 과거 기록의 자동 분석이나 연결 공백의 backfill을 하지 않는다. credential 접근 전·전송 전·응답 후마다 최신 수신 상태·기간·연결을 확인하며 편집/삭제/공백은 취소를 요청한다. 이미 발행된 외부 전송을 되돌리거나 수신하지 못한 Slack 변경까지 감지한다고 주장하지 않는다.

리스트 스레드는 `SLACK_LIST_ANALYSIS_ENABLED=true`와 기존 분석 설정을 함께 켠 경우에만 분석한다. 멘션을 새로 감지한 항목의 전체 스레드를 수신기가 읽고, 루트와 답글을 마스킹하여 메모리에서 분석 프로세스로 전달한다. 채널과 리스트 모두 기본 수집 한도는 루트 포함 200건·20페이지·65,536바이트다. 수신 DB에는 식별자, 시각, 수집 결과와 입력 대조용 해시를 기록한다. 분석기는 허용 리스트·사용자·항목과 댓글 시각을 대조한다. 리스트 기준점이나 과거 멘션만으로는 모델을 호출하지 않는다. 리스트는 폴링으로 변경을 확인하므로 수정·삭제 후 다음 조회까지 시간 차이가 생길 수 있다.

새 분석 원장은 같은 메시지/revision을 설정 변경이나 재시작으로 다시 호출하지 않게 한다. 동시 1건·runtime별 UTC 하루 20시도·실패 후 자동 재시도 없음이 자동 분석의 추가 한도다. 모델 응답은 기존 JSON schema·근거 ID/줄 범위·민감정보·빈 수정 제안 검사를 통과해야 로컬 보고서로 보관한다. 보고서 본문은 수신 기록의 만료 시각과 분석 시작 후 24시간 중 짧은 기간만 유지한다. 새 버전으로 수신 DB를 처음 열면 이전 버전이 저장한 채널 본문·스레드와 리스트 댓글 발췌문을 제거한다. 기존 보고서는 수신 범위와 입력 해시가 확인되고 기한이 남은 경우 조회할 수 있다. 중복 방지·상태 메타데이터는 유지한다. 의미적 정확성이나 실제 회사 검토 완료를 표시하지 않는다.

native 호출 전 `slack-analysis-active.json`을 단건 생성·fsync하고 확정된 정상/실패 종료 뒤 자기 inode인 경우에만 제거한다. 정리 불확실·알 수 없는 오류·controller hard kill은 marker를 보존하며 다음 시작을 차단한다. SQLite의 `INTERRUPTED` 전환만으로 native 정리를 완료했다고 해석하지 않는다. 프로세스 감독은 6.5초 정리 유예 뒤 살아 있는 controller에 KILL을 요청하고 두 child의 close를 기다린다. native의 기존 guardian/단건 예산은 그대로이며 OS 전체 종료의 절대 시간 보증은 아니다.

### 전송 분리

`slack-listen --review`로 띄우는 로컬 웹 화면은 별도 프로세스에서 동작한다. 브라우저는 터미널 주소의 실행별 접근 키로 같은 출처의 조회 API를 호출한다. 서버는 `127.0.0.1`에만 바인딩하고 허용한 페이지·정적 파일·GET 조회만 제공한다. 조회 worker는 Slack 토큰과 모델 설정 경로를 받지 않으며, 수신 기록과 분석 보고서를 읽기 전용 SQLite 연결로 대조한다. 원본 검증과 만료 검사를 통과한 보고서만 브라우저에 전달하며 응답에는 `Cache-Control: no-store`를 적용한다.

로컬 보고서 출력과 Slack 메시지 전송을 서로 다른 경로로 둔다. 초기 외부 전송 어댑터는 비활성화하고, 모델·보고서 내용만으로 활성화하지 못하게 한다.

Slack 메시지 전송, 외부 모델 호출, Git 원격 변경은 서로 다른 목적지와 자료를 다루므로 각각 정책을 검사한다. 코드 변경 승인은 어느 전송에도 포괄적인 허가가 아니다.

### 단계 4-A의 합성 답장 승인과 모의 전송

이 단계의 구현은 2026-11-11의 후속 개발 요청에 한정한다. 실제 Slack 쓰기 권한·토큰·네트워크를 추가하지 않는다. 합성 `W_LOCAL`·`C_ALLOWED`의 원래 요청 스레드와 코드에 고정한 일반 텍스트 요약만 계획으로 만든다. 임의 본문·다른 수신자·DM·첨부·알림 멘션·코드 전문·모델 출력·저장소 자료는 답장 입력으로 받지 않는다. 고정 본문 일치, 본문 해시·바이트 수와 지원 비밀/개인정보 패턴을 검사하며 이를 실제 회사 자료의 분류 정책으로 간주하지 않는다.

`ReplyPlan`은 `synthetic-reply-v1`·`mode: mock`, OS 소유자, 원래 요청 ID·workspace/channel/message/thread·요청자·요청/문맥 revision·완전성·공백·만료, 목적지, 본문 해시·바이트 수, 생성·만료 시각과 보관 정책에 결합한다. 승인 전 `reply-plan` 또는 `reply-inspect`에서 정확한 대상·유효 본문·계획 해시를 확인한다. 소유자는 현재 OS UID의 `os-user:<uid>`이며 UID 미지원·다른 소유자를 거부한다. 승인 입력은 정확한 `planHash`와 필수 정수 TTL 1~60분이다. 기본값은 없고 30분을 권장하며 만료는 본문/source 만료 이내로 제한한다. 합성 source는 생성 후 24시간 동안 유효하므로 본문 보관 설정이 더 길어도 계획·본문 유효기한은 최대 24시간이다.

별도 `replies.sqlite`를 사용하며 기존 `tasks.sqlite`·`execution.sqlite`·Slack inbox의 승인과 작업을 전송에 사용하지 않는다. 승인 생성과 `APPROVED` 전환, 승인 소비·Task `SENDING`·전송 시도 생성은 각각 같은 SQLite 트랜잭션이다. 소비한 승인 `usedAt`은 실패해도 복원하지 않는다. 계획/본문/목적지 변조, 요청·문맥 revision 변화, 새 reply와 취소는 기존 승인을 무효화한다. 불완전·공백·만료·최신성 미확인은 승인과 전송을 막는다. 합성 이벤트의 중복 ID·동일 payload는 멱등 처리하고 다른 payload 재사용·오래된 revision을 거부하거나 무시하여 상태를 되돌리지 못하게 한다.

가짜 어댑터 성공은 `SIMULATED`이며 실제 Slack 전송 성공이 아니다. 확실한 미전송은 시도 `NOT_SENT`와 Task `FAILED`로 남기고, 새 승인으로만 수동 재시도한다. 자동 재시도는 없다. 불확실한 결과·어댑터 예외와 `SENDING`의 무효화는 `UNKNOWN`으로 남기며 다시 승인하거나 전송하지 않는다. 승인 소비 이후 DB 종료·프로세스 중단으로 남은 `SENDING`은 문맥이 유효하면 시작·조회 시 그대로 보존하고 명시적 `reply-recover`로 `UNKNOWN`을 확정한다. 별도 본문/source 만료·무효화도 진행 중 시도를 `UNKNOWN`으로 차단한다. 복구는 멱등이며 전송 재개·승인 소비 복원을 하지 않는다. 늦은 취소는 이미 수행한 모의 결과를 되돌리지 않는다.

모든 `reply-*` 명령은 기존 전역 lease를 사용한다. 실시간 Slack 수신과 동시에 실행하지 않고 수신 공백 중 실제 요청 변경을 감지한다고 주장하지 않는다. 답장 worker는 Node 권한 모델로 하네스 읽기·비공개 데이터 디렉터리 쓰기만 허용하며 네트워크·하위 프로세스·추가 worker·외부 native addon 권한을 주지 않는다. 환경은 `LANG`·`TZ`만 전달하며 토큰을 상속하지 않는다. DB와 저널은 소유 UID·비공개 권한·symlink/hardlink를 검사한다. 이는 같은 OS 사용자와 신뢰하는 하네스 코드 안의 경계이며 악성 호스트·관리자 권한으로부터의 격리는 아니다.

본문은 별도 만료 payload에만 저장하며 승인 snapshot·전송 시도·영속 보고서에 복제하지 않는다. `bodyRetentionHours`는 기본 24시간·1~168시간이며 실제 만료는 source의 24시간 기한과 비교해 더 짧게 정한다. `reply-plan`·`reply-inspect`만 유효 본문을 stdout에 표시하고 승인·전송·취소·무효화·복구 출력에는 본문을 넣지 않는다. 사용자가 redirect한 stdout의 보관·삭제는 사용자의 정책을 따른다.

감사 기록은 본문 없이 계획/본문 해시·목적지·revision·소유자·승인·제어·시도 결과를 남긴다. `auditRetentionDays` 기본 `null`은 이 합성 metadata를 DB 수명 동안 보관한다는 뜻이며 회사 정책의 기본값이 아니다. 1~3650일을 명시하면 terminal 작업의 감사 기한이 지난 뒤 metadata를 제거하되 최소 task ID·계획 해시 중복 marker는 DB 수명 동안 유지한다. 진행 중 작업은 감사 정리로 제거하지 않는다. 만료 본문·감사 정리는 각 답장 명령 시작과 `reply-prune`에서 수행하므로 프로그램 중지 중에는 다음 실행까지 남을 수 있다. 논리 삭제는 물리적 완전 삭제를 보장하지 않으며 DB 폐기 뒤 과거 중복 차단도 보장하지 않는다. 실제 회사 도입 전에는 이 metadata 범위·DB 폐기·백업을 포함한 별도 보관 정책이 필요하다.

### 단계 4-B-1의 오프라인 HTTP 계약 진단

`slack-post-check`는 실제 Slack 쓰기를 연결하지 않는 계약 진단이다. `slack-post-contract-v1`·`offline-http`의 intent는 설정 hash·합성 대상·본문 hash·요청 revision·문맥 hash·만료를 묶는 검증 입력이며, 소유자의 전송 승인이나 영속 승인 소비를 대신하지 않는다. 단계 4-A의 `synthetic-reply-v1`·`mode: mock` 계획/승인과 기존 코드·실행 승인을 받아들이지 않는다. 기존 승인 DB는 열거나 바꾸지 않고 진단 통과를 활성화 토큰으로 저장하지 않는다.

`liveEnabled`는 `false`로 고정하고 기본 HTTP 포트는 요청을 0회 수행한다. 진단에서 합성 포트를 명시적으로 주입할 때만 고정 합성 workspace/channel/bot/user·thread·본문과 가짜 token으로 `auth.test`·`conversations.replies`·`chat.postMessage` 요청 직렬화를 검증한다. 실제 토큰/설정/본문/대상 입력과 실전송 활성화 옵션, 전역 `fetch`를 사용하는 실제 transport는 제공하지 않는다. 실제 승인된 계정·토큰이나 회사 자료를 fixture로 사용하지 않는다.

identity·요청 revision·문맥 hash·완전성·만료를 재검증하고 새 reply·불완전·만료·identity 불일치가 있으면 post 전 차단한다. 요청에는 고정한 스레드의 일반 텍스트와 확장 제한만 포함하고 redirect를 거부한다. 요청 제한 250ms·응답 16KiB를 적용하며 자동 재시도는 없다. 합성 성공 응답의 channel·message·thread·bot·본문을 대조한 결과는 `OFFLINE_CONFIRMED`다. 확실한 미전송은 `NOT_SENT`, post 이후 서버 오류·timeout·malformed/oversized 응답·receipt 불일치는 `UNKNOWN`으로 분리한다. 이 상태는 HTTP 계약 진단 결과이며 실제 메시지 전달이나 운영 중복 방지를 보장하지 않는다.

NestJS application context의 제한 worker는 하네스 읽기·비공개 데이터 디렉터리 쓰기만 허용하고 네트워크·하위 프로세스·추가 worker·외부 native addon 권한과 호스트 토큰을 받지 않는다. 가짜 token·본문·원시 HTTP 응답은 메모리에서만 사용하며 stdout과 `<data-dir>/slack-post-checks/<verificationId>/report.json`에 복제하지 않는다. 보고서에는 진단/receipt metadata·해시·정적 원인·호출 횟수와 `passed`·`failed`·`not_run`을 남긴다. 합성 진단 metadata의 로컬 보고서 보관은 실제 회사 보관 정책의 기본값이 아니다.

실제 전송은 아래 4-B-2의 별도 정책·저장소·승인을 사용한다. 이 합성 진단의 thread 재조회는 실제 수신 공백·문맥 경합을 해결하지 않는다. 4-A 승인과 4-B-1 intent/성공 보고서를 실전송 권한으로 재사용하지 않는다.

### 단계 4-B-2의 고정 시험 문구 단건 전송

`slack-live-test-v1`은 허가된 개인 테스트 workspace의 공개 채널·root 스레드 하나만 다루며 `live-replies.sqlite`를 사용한다. 기본 live 활성화는 `false`다. 기존 코드·실행·mock 승인과 오프라인 진단 intent/성공 보고서는 live 계획이나 승인으로 전환하지 않는다. 실제 대상 ID는 로컬 CLI와 비공개 DB metadata로 관리한다. token은 환경 주입 또는 TTY 숨김 입력으로만 받고 설정 파일에는 넣지 않는다. 실제 ID·token·런타임 DB는 fixture·Git에 넣지 않는다. 회사 계정·자료와 자동 업무 답장은 이 단계의 허가 범위가 아니다.

허용 원문은 `하네스 전송 테스트`라는 root 메시지 한 개이고 reply가 없어야 한다. 전송 본문은 코드의 고정 일반 텍스트 `하네스 Slack 단건 전송 테스트입니다. (4-B-2)`뿐이다. 본문·파일·URL에서 임의 전송 내용을 받지 않는다. 첨부·DM·계획에 고정한 대상 외 채널 전송·알림 멘션·링크 확장·Slack 수정/삭제 API를 제공하지 않는다. 게시 메시지 보관은 해당 Slack workspace 정책을 따른다.

plan·approve·send는 `auth.test`와 `conversations.replies`를 재호출해 workspace/bot/user와 원래 root, 고정 원문, raw revision·문맥 hash·완전성을 확인한다. source는 관측 시각·revision·hash·identity metadata만 저장하고 Slack 원문은 저장하지 않는다. 5초 이내 관측만 승인 생성·전송에 사용할 수 있다. 원문 편집·삭제·새 reply·부분 조회·만료·identity 변경을 확인하면 차단한다. 같은 데이터 디렉터리의 실시간 수신과 live 명령은 전역 lease로 직렬화한다. 이 경로는 수신 이벤트의 완전한 추적이나 Slack 조회와 POST의 원자성을 보장하지 않는다. 마지막 조회와 실제 게시 사이 외부 변경은 막을 수 없으며, 5초 이내 확인만 사용하는 단건 시험의 한계로 명시한다.

계획은 정책·설정을 포함한 계획 hash·OS UID 소유자·목적지·source identity·본문 hash·생성/만료를 묶으며 최대 24시간 유효하다. 소유자는 검토한 정확한 계획 해시에 기본값 없는 정수 TTL 1~60분을 지정해 새 live 승인을 만든다. 30분을 권장하고 계획 만료를 넘지 않는다. 승인만으로 전송하지 않는다. send는 저장소 트랜잭션에서 승인 소비·`SENDING` 시도·작업 상태를 함께 commit한 뒤 POST를 최대 한 번 호출한다.

channel·새 message timestamp·thread·bot·본문이 일치하는 성공 receipt만 `SENT`다. 명백한 API 거부·rate limit은 `NOT_SENT`/`FAILED`이며 새 승인으로만 수동 재시도한다. POST 이후 timeout·서버 오류·redirect·응답 형식/크기 오류·receipt 불일치는 `UNKNOWN`이다. `recover`는 중단된 `SENDING`을 `UNKNOWN`으로 확정하며 자동 재전송·소비 승인 복원은 없다. `SENT`·`UNKNOWN`은 workspace/channel/root 키의 최소 중복 marker를 DB 수명 동안 남겨 다른 task ID의 새 계획도 막는다.

실제 HTTP는 고정한 세 API만 사용하고 요청 10초·응답 32KiB·redirect 거부·자동 재시도 0을 강제한다. `SLACK_SEND_TOKEN` 환경 주입 또는 TTY 숨김 입력으로 받은 자격증명은 plan·approve·send worker에만 전달하며 argv·설정·DB·stdout·보고서·오류에 기록하지 않는다. inspect/list/cancel/recover/prune에는 token·네트워크를 주지 않는다. Node 권한으로 하네스 읽기·비공개 데이터 쓰기를 제한하고 child process·추가 worker·불필요한 호스트 환경을 차단한다. 어댑터의 고정 URL 검사는 호스트별 OS 네트워크 격리나 악성 코드용 sandbox와 다르다.

고정 전송 본문도 DB·승인 snapshot·시도·영속 보고서에 복제하지 않는다. 계획 유효기간 안에서 코드 상수로 재구성해 검토한다. terminal 감사 metadata는 마지막 상태 변경부터 30일 뒤 정리하고 `SENT`·`UNKNOWN`의 최소 대상 marker는 유지한다. 정리는 명령 실행 시 수행하므로 중지 중 만료 자료는 다음 실행까지 남을 수 있으며 논리 삭제는 백업·디스크의 물리적 완전 삭제를 보장하지 않는다. DB 폐기 뒤에는 과거 중복 차단을 보장할 수 없다.

구현 검사와 실제 게시는 구분한다. 단위·통합·CLI의 합성 응답 검증을 통과해도 실제 전송 권한이 생기지 않는다. 실제 게시 전에는 대상·고정 본문·계획 해시·TTL을 구체적으로 검토하고 별도 소유자 승인을 받아야 한다. 개인 테스트 workspace에서 이 절차를 거친 실제 단건 시험은 로컬 `SENT` 시도 한 개·승인 소비 한 번과 Slack UI의 댓글 한 개·고정 본문·receipt 일치로 확인했다. 이 확인은 회사 운영·자료·AI·실제 업무 자동 답장의 승인이 아니다. 검증 상태는 [4-B-2 결과](history/stage-4b2-result.md)를 따른다.

### 단계 4-C-1의 오프라인 브랜치 계약

`synthetic-branch-v1`·`offline`·`simulate-branch` 계획과 `branches.sqlite`는 모의 검증 전용이다. 작업 유형별 브랜치명과 고정 합성 source의 repo/remote/base/diff를 hash에 결합하며 실제 저장소 경로·임의 브랜치명·원격·명령·모델 출력을 받지 않는다. 커밋·diff hash는 실제 Git 객체를 검증한 증거가 아니다. 기존 조사·실행·Slack 승인과 DB는 사용하지 않는다.

OS UID 소유자·정확한 계획 hash·필수 정수 TTL 1~60분을 검증하며 계획은 최대 24시간 유효하다. 승인 소비·작업 `SIMULATING`·시도 생성은 한 트랜잭션이다. 작업당 모의 시도는 한 번이며 실패·중단 뒤에도 소비 승인을 복원하지 않는다. 확정 모의 성공 `SIMULATED`, 충돌 `NOT_CREATED`/`FAILED`, 불확실 `UNKNOWN`을 구분한다. 변경·취소가 진행 중 시도를 무효화하면 `UNKNOWN`으로 확정하고 늦은 결과를 거부한다. 시작·조회는 자동 실행하지 않고 명시적 복구는 중단된 `SIMULATING`을 `UNKNOWN`으로 전환한다.

모든 명령은 전역 lease·비공개 DB/sidecar의 소유자·권한·symlink/hardlink 검사를 사용한다. worker는 최소 환경과 데이터 디렉터리 쓰기만 받고 네트워크·child·추가 worker·외부 native addon 권한과 상속 토큰을 차단한다. source·승인 snapshot·모의 receipt·제어 이력은 합성 metadata로 DB 수명 동안 남으며 자동 정리는 제공하지 않는다. 같은 OS 사용자와 하네스 코드는 기존처럼 신뢰한다.

실제 Git·Codex·외부 모델·회사 저장소는 연결하지 않는다. commit·push·PR/MR 명령은 제공하지 않고 모의 승인을 실제 작업 권한으로 승격하지 않는다. 실제 연결에는 새로운 실행 정책·승인·격리·자료 처리 검증이 필요하며, [4-C-1 결과](history/stage-4c1-result.md)의 모의 통과를 그 검증으로 대신하지 않는다.

### 단계 4-C-2의 독립 합성 Git 작업

`local-synthetic-branch-v1`·`local-synthetic`·`create-branch`와 별도 `git-branches.sqlite`를 사용한다. 기존 4-C-1 모의 승인이나 코드 실행·Slack 승인을 실제 ref 생성에 사용하지 않는다. plan은 작업 유형과 private data directory만 받아 고정 합성 source/workspace를 배타적으로 준비한다. 회사/사용자 저장소 경로·원격·브랜치명·코드·명령은 입력으로 열지 않는다. 두 저장소의 초기 commit은 합성 fixture 준비이며 승인 후 변경을 commit하는 기능이 아니다.

작업 root는 `<data-dir>/git-branches/<task-id>`로 고정하고 정확한 경로·OS UID·소유 manifest·token을 확인한다. source와 workspace는 Git 객체·hardlink·공유 `.git` 없이 각각 초기화한다. source의 파일 `0444`·디렉터리 `0555`를 유지하고 workspace도 기본 동결하되 `.git/refs/heads`와 새 유형 디렉터리만 `0700`, 생성 ref만 `0600`을 허용한다. source/workspace의 파일 목록·owner·권한·symlink/hardlink·엔트리 수·총 바이트를 먼저 검사한 뒤 nofollow와 전후 metadata 확인을 사용해 제한된 읽기를 수행한다. 예상 밖 파일의 본문·이름은 출력하지 않으며 원시 파일 오류도 정적 코드로 바꾼다.

계획 hash는 작업 root·token·작업 유형·브랜치명·실제 기준 커밋·source/workspace hash·소유자·정책·24시간 유효기간을 결합한다. 정확한 planHash와 필수 정수 TTL 1~60분으로 새 승인을 만들며 승인 만료는 계획 만료 이내다. 승인과 실행 직전에 모든 경계와 ref 부재를 재검증한다. 동일 OID를 가리키는 ref도 이미 존재하면 생성하지 않는다. source·HEAD·main·기존 Git metadata는 유지하며 계획 ref와 선택적인 유형 디렉터리만 정규화 hash에서 제외한다.

승인 소비·`RUNNING`·`claimed`를 한 트랜잭션으로 저장한다. `writing` 단계와 시작 시각을 먼저 기록하고 짧은 동기 DB guard에서 generation을 확인한 뒤 ref를 배타적으로 생성하며 `O_SYNC`로 동기 쓰기를 요청한다. Node 제한 worker에서 `fsyncSync`가 허용되지 않으므로 해당 호출을 위해 권한을 확장하지 않는다. 프로세스 중단 복구를 검증하며 디렉터리 fsync·OS/전원 장애 내구성은 보장하지 않는다. 생성 뒤 `created`와 `refCreatedAt`, 완료 뒤 `finishedAt`과 전후 관찰을 저장한다. 취소·실패·중단 뒤 승인 소비를 복원하지 않으며 작업당 시도는 한 번이다. 대기 취소는 승인 revoke와 `CANCELLED`를 함께 반영하고, `RUNNING` 취소는 generation fence를 세워 이후 쓰기를 막으며 이미 만든 ref는 보존한다.

시작·inspect는 중단된 `RUNNING`을 유지한다. 명시 recover는 소유 identity·저장된 단계·현재 작업 영역을 확인하고 `INTERRUPTED`, 취소 기록이 있으면 `CANCELLED`, 경계 미확인은 `BLOCKED`로 보고한다. 정확한 ref가 관찰되더라도 성공으로 소급하지 않고 반복 복구는 기존 기록을 보존한다. 빈 유형 디렉터리는 부재, 부분 ref는 unsafe이며 자동 수리·재생성·ref 삭제는 하지 않는다.

모든 CLI는 같은 data directory의 전역 lease를 사용하므로 실행 중 별도 CLI cancel은 lease와 경합한다. 내부 generation fence가 실시간 CLI 인터럽트나 대상 요청의 지속 감지를 보장하지 않는다. 제한 worker는 최소 환경·하네스 읽기·private data directory 쓰기만 받고 네트워크·child·추가 worker·상속 token을 차단한다. 합성 작업물과 감사 기록을 자동 정리하지 않는다. 파일 권한·소유 manifest·Node 권한은 같은 OS 사용자와 신뢰하는 하네스라는 경계 안에서 동작하며 악성 코드용 sandbox나 회사 보안 검토 통과를 뜻하지 않는다. 이 4-C-2 경로는 실제 Codex·회사 자료·checkout·코드 변경·작업 결과 commit·push·PR/MR을 제공하지 않는다.

### 단계 4-C-3의 합성 작업 브랜치 실행

새 `synthetic-branch-execution-v1` 정책을 `branch-execution.sqlite`와 `branch-executions/`에 분리한다. 3-A의 기록용 승인, 3-C/D의 `synthetic-execution-v1`, 4-C-1의 모의 승인, 4-C-2의 `local-synthetic-branch-v1`은 이 실행을 허용하지 않는다. 기존 계획의 정확한 키·승인·DB 경계를 유지하며 새 profile만 브랜치 metadata를 필수로 받는다. 명령은 고정 fixture와 `feature|fix|chore|refactor`를 받고 실제 저장소 경로·임의 브랜치명·patch·shell·등록 밖 명령·원격을 입력으로 제공하지 않는다.

계획은 작업 ID·OS 소유자·정확한 `<data-dir>/branch-executions/<task-id>/source` 경로, `<type>/task-<task-id>`·main·예상 symbolic HEAD, 기준 커밋·source hash, 허용된 `src/message.mjs` patch와 등록 검사, Docker identity·격리 제한, 생성·24시간 만료를 hash에 결합한다. 새 승인에는 불변 계획을 보관하고 TTL은 필수 정수 1~60분이며 계획 만료 이내다. 승인 및 실행 진입에서 소유자·TTL·원본·기준·계획·정책을 다시 확인하고 실행은 실제 Docker 사전 검증 뒤 승인 소비·Run 생성·`RUNNING`을 원자 저장한다. TTL 경과가 진행 중 실행을 중간 재승인하는 모델은 아니며 시작 뒤에는 generation fence, 강제 명령 시간 제한과 최종 성공 재검증을 사용한다.

합성 source는 고정 초기 commit으로 준비한 파일 `0444`·디렉터리 `0555`이고, 승인 전 작업 브랜치·patch·Docker 실행은 없다. 실행 후 독립 worktree를 같은 고정 파일로 초기화하여 source와 Git 객체·hardlink·공유 metadata 없이 분리한다. private 부모 경로·현재 OS 소유자·정확한 경로 집합·링크·모드·크기·엔트리 수를 확인한 뒤 승인된 ref를 배타적으로 생성하고 HEAD를 그 ref로 선택한다. 같은 OID의 기존 ref도 덮어쓰거나 reset하지 않는다. source의 HEAD·main과 worktree의 main은 기준 커밋에 남기며 작업 ref에도 새 작업 commit을 만들지 않는다.

브랜치 생성·선택은 `workspace_preparing` 의도를 영속화한 뒤 수행한다. 선택 완료 Git hash를 최초 `workspace_ready` 증거로 저장하며 이후 hash를 새 기준으로 갱신하지 않는다. patch·검사 전후와 새 프로세스 관찰은 exact Git 경로 목록, HEAD·main·작업 ref의 실제 내용과 전체 Git hash를 검사한다. 예상 밖 Git 파일의 본문은 읽지 않으며 관찰 결과에 비밀 파일 이름·본문·원시 파일 오류를 남기지 않는다. 증거 저장 전 부분 생성이나 선택 중단으로 작업물이 남으면 `BLOCKED`로 보존하고 수리·재생성·삭제하지 않는다.

고정 patch는 신뢰하는 하네스가 호스트의 합성 작업 영역에 적용한다. 대상 코드를 호스트에서 import하거나 실행하지 않으며, 모델이나 임의 프로그램에 호스트 쓰기 권한을 주지 않는다. 기존 Docker adapter는 `.git` 없는 읽기 전용 view와 고정 이미지·등록 argv, 네트워크 없음·nonroot·읽기 전용 root·capability 제거·권한 상승 금지·기본 seccomp, 자원·시간·출력 제한을 유지한다. 검사 코드의 쓰기 공간은 16MiB tmpfs뿐이다. 합성 Git 작업 영역이나 호스트의 Node 권한 설정 자체를 악성 코드용 sandbox로 설명하지 않는다.

inspect·cancel·invalidate는 3-D와 같이 전역 lease를 우회하는 짧은 실행 DB 트랜잭션으로 동작한다. 실행·복구는 전역 lease를 유지한다. 무효화는 generation을 바꾸어 새 동작과 늦은 성공을 거부하고 이미 시작한 container는 저장된 소유 identity를 검증한 뒤 정리한다. 명시 recover는 저장한 Git/파일/view 증거와 현재 작업물을 비교하며 확인된 중단은 `INTERRUPTED`, 취소는 `CANCELLED`, 정리·관찰 불확실은 `BLOCKED`로 기록한다. 동일 승인·작업 재실행, 승인 소비 복원, 자동 수리·삭제는 제공하지 않는다. 원본·브랜치·실제 diff·검사·정리·복구 결과는 로컬 감사 기록으로 남긴다.

이 단계의 fixture 초기 commit은 합성 준비이며 작업 결과 commit과 구분한다. 실제 Codex·회사 자료·Slack 요청 연결·임의 코드 수정/실행·작업 결과 commit·push·PR/MR은 제공하지 않는다. 실제 Docker 검증과 모의 backend 테스트, 회사 보안 검토를 구분하며 최종 근거는 [4-C-3 결과](history/stage-4c3-result.md)를 따른다.

### 단계 4-C-4의 모델 호출·제안·실행 경계

모델 호출과 제안 적용은 독립된 승인 대상이다. `codex-proposal-*`의 승인은 계획에 표시한 고정 합성 자료의 단건 전송만 허용하며 파일 변경이나 Docker 검사를 열지 않는다. 검증된 제안을 내보낸 뒤 `codex-execution-*`에서 새 계획을 검토·승인해야 한다. 기존 조사·3-C/D·4-C-1/2/3 승인을 재사용하지 않는다.

| 경로 | 정책·저장 위치 | 승인 범위 |
| --- | --- | --- |
| 모델 호출 | `synthetic-codex-proposal-v1`, `codex-proposals.sqlite`, `codex-calls/<proposal-id>/` | 고정 입력의 모델 호출 한 번과 응답 검증 |
| 제안 적용·검사 | `synthetic-codex-execution-v1`, `codex-execution.sqlite`, `codex-executions/<task-id>/` | 새 계획에 포함된 1파일 patch·작업 브랜치·등록 Docker 검사 |

CLI 설정 버전 `codex-cli-proposal-v1`은 enabled·실행 파일 경로/SHA-256·모델·인증 방식·60초·16KiB 한도를 고정한다. 호출 계획은 이 설정 hash, 고정 입력 hash, 제안 UUID·OS 소유자·작업 유형·24시간 만료에 결합한다. 새 승인 TTL은 필수 정수 1~60분이고 계획 만료를 넘지 않는다. 승인·호출·내보내기에 설정 hash 일치를 요구하며 호출 직전에는 전달된 과거 시각이 아닌 실제 현재 시각으로 만료를 확인한다. 승인 소비·RUNNING·단일 시도를 외부 모델 포트 호출 전에 원자 저장한다.

전송할 자료는 합성 `src/message.mjs`의 `export const message = 'before';`와 줄바꿈, 값을 `approved`로 바꾸라는 고정 요청이다. CLI가 계획과 함께 입력 전체·hash·모델·인증 방식·고정 목적지·호출/시간/크기 한도를 표시한다. 회사 자료·Slack 본문·사용자 저장소·임의 요청 문구를 붙이지 않는다. 승인 전 모델 호출은 없으며 READY도 실행 승인이 아니다.

기존 ChatGPT 로그인 사용은 사용자가 그 인증 방식을 명시적으로 선택한 경우에만 허용한다. 이번 합성 연결의 기존 로그인 경로도 그 선택에 따른다. 신뢰하는 부모가 run 경로에서 `~/.codex/auth.json`의 canonical 경로·현재 UID·비공개 권한·일반 파일·단일 링크·32KiB 한도와 token 만료를 검사한다. 서명·계정 유효성은 upstream 응답으로 확인하며 로컬 만료 검사를 인증 검증 완료로 설명하지 않는다. refresh token을 사용해 갱신하거나 auth 파일·기존 설정을 복제·수정하지 않는다. API 키 방식은 전용 `CODEX_PROPOSAL_API_KEY`만 읽는다. 실제 credential은 DB·계획·보고서·자식 환경·원시 로그에 넣지 않는다.

Codex는 새 private HOME/CODEX_HOME와 최소 환경에서 실행한다. 기존 사용자 설정·rules·hooks·MCP·plugins·apps·shell·multi-agent·web·기타 모델 도구를 상속하거나 활성화하지 않는다. `--ignore-user-config`, `--ignore-rules`, `--ephemeral`, `--strict-config`, read-only와 기능 비활성화를 사용하되 이것만으로 격리를 주장하지 않는다. 실제 실행 파일은 macOS arm64 native Codex 0.154.0의 canonical 경로·일반 파일·링크·권한·SHA-256을 검사하고 격리 안의 version 출력도 정확히 비교한다.

외부 macOS SBPL은 기본 거부에서 지정 실행 파일·필요한 시스템 library·전용 작업 디렉터리와 localhost broker의 TCP 포트만 허용한다. 합성 실행 작업 트리와 승인 DB, 기존 HOME·자격증명은 Codex가 읽지 못하게 분리한다. 모델 호출 전에 동일 profile 생성기로 host canary 읽기, 영역 밖 쓰기, 추가 process 실행, 다른 TCP 포트와 Unix socket 접속의 거부 및 broker 접속 성공을 진단한다. 이것은 해당 OS·native CLI·profile의 검증 범위이며 다른 OS나 임의 코드 실행 환경의 보안 검토를 대신하지 않는다.

Codex 자식과 guardian에는 실제 credential 대신 매 호출 생성한 난수 capability를 전달한다. localhost broker는 constant-time capability 비교, 정확한 POST 경로·요청 조건·단일 수신/호출을 확인한다. 자식의 body·도구·자격증명·주소를 그대로 중계하지 않고 부모가 승인한 모델·고정 합성 입력·출력 JSON schema와 `tools: []`, `store: false`를 포함한 body를 새로 만든다. API 키는 `https://api.openai.com/v1/responses`, ChatGPT 로그인은 `https://chatgpt.com/backend-api/codex/responses`만 사용한다. redirect와 retry를 거부하며 upstream 요청은 최대 한 번이다. 프롬프트나 모델 출력으로 목적지·전송 자료·도구 권한을 넓힐 수 없다.

호출 전체는 60초, 최종 모델 JSON은 16KiB, Codex stdout/stderr 합계는 128KiB, broker 입력과 upstream stream은 각각 256KiB로 제한한다. 원시 stderr는 크기만 세고 보존·출력하지 않는다. credential을 갖지 않는 guardian은 부모 IPC 연결을 감시하고 취소·시간 초과·부모 단절 때 sandbox 자식 프로세스 그룹을 SIGKILL한다. 일반 취소·완료는 child close와 broker close까지 기다린 뒤 run이 반환하고 lease를 해제한다. 부모 자체의 강제 종료와 남은 프로세스 정리 실증은 결과 문서에 별도 근거를 남긴다.

Upstream은 256KiB 안의 완성 JSON 또는 SSE 완료 이벤트를 검증하고, 도구 호출 없는 assistant text 한 건만 CLI용 SSE로 정규화한다. 응답이 미완료이거나 도구 호출을 포함하면 거부한다. 실제 사용량을 새로 추정하지 않으며 CLI 중계용 usage 0은 과금·토큰 사용량 근거가 아니다. 오류 원문은 저장하지 않고 HTTP 상태·알려진 protocol field만 정적 실패 코드로 분류한다.

Codex 이벤트는 최종 agent message와 완료 turn을 각각 한 건 요구하고 도구 호출·다른 오류·불완전 turn을 거부한다. 지정 모델에 대해 정확히 정한 metadata 부재 경고문만 예외로 허용하며 비공개 model catalog를 복제하지 않는다. 경고는 fallback metadata를 사용했다는 사실로 기록해야 하며 모델 metadata가 완전하거나 최적 성능·호환성을 검증했다는 뜻이 아니다. 응답 본문은 `path`와 `content` 두 문자열 키만 가진 JSON이어야 한다. 중복/추가 키·다른 경로·8KiB 초과 내용·빈 내용·NUL·잘못된 Unicode·비밀 패턴·원본과 동일한 내용은 거부한다. 유효한 내용과 원시 응답 SHA-256만 저장하고 잘못된 원문·오류 본문·token은 저장하지 않는다. 이 검사는 코드 의미·무해함·검사 통과를 증명하지 않는다.

호출 취소는 generation을 바꾸어 늦은 결과를 READY로 저장하지 못하게 한다. 이미 수신한 READY를 취소하면 결과의 감사 기록은 보존하되 export를 거부한다. inspect는 중단된 RUNNING을 유지하고 recover만 INTERRUPTED로 확정한다. 실패·취소·중단 뒤에는 같은 제안을 다시 호출하거나 승인 소비를 복원하지 않는다. proposal inspect/cancel은 짧은 DB 트랜잭션으로 전역 lease를 우회하고 run/recover는 lease를 유지한다.

실행 계획으로 내보내기는 READY에서 EXPORTED로 전환하는 단일 트랜잭션이다. commit 후에만 결과를 반환하며 같은 UUID·작업 유형·입력/응답/설정 hash를 새 실행 계획으로 옮긴다. 변환 뒤 실행 DB나 source 준비가 실패해도 소비를 되돌리지 않는다. 실행 계획 hash는 `validatorVersion: codex-proposal-v1`과 제안 근거, 실제 patch 내용·전후 hash, 브랜치·기준·source·등록 명령·Docker 정책을 포함한다. 소유자가 새 실행 계획을 승인하기 전에는 source fixture 준비 외 작업 브랜치·patch·Docker 검사를 만들지 않는다.

제안 적용은 신뢰하는 하네스가 승인한 `src/message.mjs` 한 파일에 수행한다. Codex에게 작업 트리 쓰기 포트를 주지 않고 제안 코드를 호스트에서 import·실행하지 않는다. 실행 시 독립 Git의 main·source·선택 후 Git 증거를 유지하며 Git 없는 읽기 전용 Docker view에 기존 네트워크·nonroot·root filesystem·권한·자원·시간·출력 제한을 적용한다. 실제 diff·검사 결과·취소·복구는 기존 실행 기록으로 보관한다. 회사 자료·회사 저장소·Slack 요청 연결·작업 결과 commit·push·PR/MR은 허용하지 않는다. 모든 실증의 최종 범위와 제한은 [4-C-4 결과](history/stage-4c4-result.md)를 따른다.

### 단계 4-C-5의 오프라인 조사 경계

`synthetic-readonly-investigation-v1`은 합성 fixture의 읽기와 선택한 근거의 모의 모델 전달만 허용한다. 읽기 파일·줄, 전달할 근거 ID·입력 hash, 빈 수정/명령 범위가 계획과 승인에 묶인다. 읽은 파일이나 모델의 수정 제안을 실행 허용 목록으로 복사하지 않는다. 기존 조사·Codex 제안·실행·Slack 승인을 재사용하지 않고 실행 export도 제공하지 않는다.

승인 전에는 원본 검증과 로컬 문맥 준비만 수행한다. 호출은 계획·payload·현재 시각·원본 identity를 검증한 뒤 소비한 승인으로 한 번만 진행한다. 실제 모델·네트워크·로그인 정보 없이 고정 응답 worker를 사용하며 `live`·임의 저장소·원격·본문·실행 명령 입력은 거부한다. worker에 전달하는 자료는 선택된 근거를 직렬화한 승인 입력뿐이다.

경로·파일 identity, 비밀 패턴, 파일/줄/총량 한도, 출력 schema와 전달 근거 참조를 검사한다. 승인·일반 로그에는 원문을 복제하지 않으며 private payload의 만료를 조회·호출·재사용 경계에서 확인한다. 취소·무효화는 generation으로 늦은 결과를 거부하고 재시작은 자동 호출 없이 명시 복구한다. Node 권한 제한과 신뢰하는 하네스·동일 OS 사용자라는 경계를 악성 임의 코드용 OS 격리나 회사 보안 승인으로 표현하지 않는다.

실제 모델 호출 및 live broker 검증은 사용자가 이번 구현에서 제외했다. 실제 회사 자료·대상 코드 실행·Git 원격 작업·Slack 게시도 수행하지 않는다. 상세 수용 항목과 수행/미수행 근거는 [4-C-5 결과](history/stage-4c5-result.md)를 따른다.

### 단계 4-C-6의 가짜 전송 계약

`synthetic-readonly-transport-v1`은 `offline`/`fake` 전용 새 계약이다. 실제 전송기를 선택하거나 transport 누락 시 네트워크로 대체하지 않는다. 실제 credential 파일·환경 토큰·keychain·로그인·모델 SDK/CLI 접근도 연결하지 않는다. 합성 model/profile과 로컬 논리 목적지만 허용하며 기존 mock/구형/live 승인은 받지 않는다.

검토한 최종 요청 바이트의 `requestBodyHash`를 승인·attempt·전달 예약·복구에 결합한다. broker는 worker의 임의 본문·주소·도구·인증을 중계하지 않고 저장된 승인 본문을 전달한다. 단일 소비를 확정하기 전 전달은 0회이며, 확정 후 실패·timeout·중단에도 소비를 복원하지 않는다. 늦은 응답·불확실한 정리·원본 변조로 성공을 기록하지 않는다.

응답 envelope/stream과 최종 조사 JSON을 모두 검증한다. 거부된 raw·부분 응답은 로그·DB/payload에 보관하지 않는다. 검증된 내용만 private payload에 제한적으로 저장하고 최초 terminal 감사 시각은 조회·복구로 연장하지 않는다. 격리는 신뢰하는 하네스와 같은 OS 사용자 경계 안의 제한된 Node worker 검사이며 임의 악성 코드에 대한 OS 보안 보증이 아니다. 실제 모델·인증 접근·외부 전송·공급자 API 호환성은 `not_run`으로 기록한다. [4-C-6 결과](history/stage-4c6-result.md)에서 수용 근거를 확인한다.

### 단계 4-C-7의 인증 없는 연결 준비

`synthetic-readonly-model-preflight-v1`은 실제 모델 연결을 위한 후보 형식의 오프라인 검증이다. 새 profile·HTTP 명세·정책·승인·DB를 사용하고 이전 mock/transport/제안/실행 승인을 변환하지 않는다. 메모리 가짜 전송기는 필수이며 실제 transport·credential loader·SDK/CLI와 임의 목적지·인증 설정을 의존 그래프에 연결하지 않는다. 인증정보 값뿐 아니라 실제 인증 파일의 존재 확인·환경 토큰 탐색·인증 refresh도 하지 않는다.

고정 시험 URL은 명세 데이터일 뿐 접속 대상이 아니다. 요청에 Authorization·Cookie·계정 식별자·proxy 인증을 넣지 않는다. profile/명세와 최종 본문 hash를 승인·시도·복구에 결합하고 검토한 본문을 재직렬화하거나 헤더를 동적으로 추가하지 않는다. 소비와 전달 예약을 commit한 뒤 취소 writer와 동기 fake 호출 시작을 직렬화한다. 단건 실패·HTTP 오류·redirect·timeout은 재시도나 인증 접근으로 이어지지 않는다.

JSON/SSE는 등록한 제한된 후보 형태만 받아들이며 UTF-8·중복 키·HTTP 헤더·응답/항목 ID·이벤트 순서·최종 text·근거를 검증한다. 원시/부분/거부 응답은 보관하지 않는다. 작업 55초와 정리 5초 상한, 단일 소비, 취소 generation, 종료 증거 및 세 요청 관련 hash를 확인하는 새 프로세스 복구, private 보관 경계를 적용한다. worker의 허용 모듈 외 읽기·쓰기·네트워크·추가 프로세스 접근은 합성 canary로 검증한다.

이는 실제 공급자 호환성·인증 안전성·live OS 격리·모델 추론 품질의 실증이 아니다. 보고서는 항상 `liveReady=false`와 제외 항목 `not_run`을 기록한다. 실제 연결은 별도 정책·구체 입력 검토·새 승인·격리 검증이 필요한 후속 범위다. [4-C-7 결과](history/stage-4c7-result.md)에 검사별 근거를 남긴다.

### 단계 4-C-8의 별도 live 조사 승인

최신 metadata 진단 계획은 사용자의 TTL10분·실제1회·자동 재시도0 승인 후 실행했다. 승인·사용·소비·attempt·전달 예약·upstream은 각1회이며 `created/access-programs/value`로 실패했다. 기존 생략/null 전용 검사에서 non-null 값이 거부된 사실만 확인했으며 실제 값의 형태·내용·의미·도구 활동을 확정하지 않는다. 원본/Git·720개 코드/빌드·이전87개 파일 보존과 프로세스 종료·sandbox 부재는 사후 독립 감사 passed다. 아래 승인 전 준비·과거 실패 기록은 당시 이력이며 [최신 실제 결과](history/stage-4c8-result.md#metadata-진단-계획의-승인된-실제-단건-호출)를 우선한다. 이번 소비 승인을 복원하거나 추가 호출에 재사용하지 않았다.

metadata 정적 진단 보완은 응답 허용 권한을 넓히지 않는다. 기존 검사 순서·null/undefined·한도·민감정보 거부·공개 오류 code와 v1~v9 hash를 유지하며, `RESPONSE_METADATA`에서 경로4·등록 field39·고정 reason6의 정확한3키만 보관한다. getter 미실행·own data descriptor·일반/null prototype·enum을 검사한 동결 사본만 전달한다. 내부 WeakMap 등록과 현재 decode 검증에서 던진 오류를 함께 확인하므로 위조 transport/stream 오류와 과거의 진짜 진단 오류 재생을 현재 요청의 증거로 쓰지 않는다. 진단 실패가 원래 거부를 대체하지 않으며 `OUTPUT_LIMIT`·`TOOL_USAGE_ACTIVITY`·v1/v2 generic 오류도 보존한다. 로컬 준비 단계의 새 검토 계획은 같은 v9 설정·본문·profile·명세를 쓰고 이전 소비 승인을 재사용하지 않은 채 승인·attempt·실제 전송0에서 멈췄다. 로컬1020개·차등7416건 검증과 [새 준비 상태](history/stage-4c8-result.md#metadata-정적-진단과-새-승인-대기-계획)는 실제 모델·인증 검증과 구분한다.

최신 v9 실제 단건 검증은 사용자가 TTL10분·최대1회·자동 재시도0을 구체 승인한 뒤 수행했다. 승인·소비·attempt·upstream은 각1회이며 metadata 검증 실패로 유효 보고서가 없다. 원본/Git·코드 보존과 controller·guardian·child·프로세스 그룹 종료, sandbox 부재는 별도 사후 감사로 확인했다. 현재 실제 결과와 누적 상태는 [v9 실행·사후 감사](history/stage-4c8-result.md#v9-승인된-실제-단건-호출과-사후-감사)를 따르며 아래 준비·구형 버전 기록은 과거 이력으로 보존한다. 이번 승인은 소비됐고 추가 호출에 재사용하지 않는다.

`synthetic-readonly-live-v1`은 등록 합성 fixture의 선택 근거만 실제 모델에 보내는 새 경로다. `readonly-live.sqlite`에 별도 계획·승인·단일 소비를 기록하고 이전 mock/offline/patch 승인을 재사용하지 않는다. 기존 오프라인 명령에는 live 옵션이나 인증 경로를 추가하지 않는다. 읽기·전송 범위와 빈 수정·검사 범위, 원본 identity·revision·다섯 hash·configSnapshot을 새 승인에 고정한다.

설정은 기본 비활성이며 plan/approve/run에서 명시한 비공개 일반 파일만 안전하게 읽는다. 모델 `gpt-6.1-sol`, 기존 ChatGPT 로그인, 고정 endpoint만 허용한다. 설정 `readonly-live-codex-v1`/profile `codex-chatgpt-sse-v1` 원형은 보존하고, 응답 한도 보완은 새 `readonly-live-codex-v2`/`codex-chatgpt-sse-v2` 짝에만 적용한다. 요청 헤더는 32개·8KiB, v2 응답 헤더는 64개·16KiB로 제한하며 진단에는 count/bytes·HTTP status만 남기고 원시 헤더 값을 저장하지 않는다. 설정·profile 변경은 새 계획과 승인을 요구한다. 승인 TTL은 필수 1~60분이고 생성 후 24시간을 넘지 않는다. 승인·예약 commit과 실제 dispatch의 현재 시각·generation 검증 전에는 인증·외부 전송을 하지 않는다.

v3 응답 계약 보완은 새 설정/profile과 decoder `readonly-live-response-v2`에만 적용하며 v1·v2 계획·승인 hash를 유지한다. profile의 `responseHeaderPolicy=discard-set-cookie-v1`은 중복 Set-Cookie도 헤더 수·바이트 한도와 문자 검사를 거친 뒤 즉시 버린다. 쿠키 저장·모델 전달·다음 요청 재사용은 없으며 다른 중복 헤더는 모두 거부한다. 공식 응답 형식과의 로컬 불일치 재현을 실제 실패 원인 확인으로 확대하지 않는다. 추가 metadata는 정확한 타입·한도로 검증하고 원시 값 없는 단계별 정적 오류만 기록한다. v3 로컬 검증 뒤 별도 승인한 실제 1회도 헤더 검사에서 실패했으며 소비 승인은 복원하지 않는다.

v4 헤더 보완은 새 설정/profile에 decoder `readonly-live-response-v3`와 `http-token-discard-set-cookie-v1`을 결합한다. HTTP token 이름·ASCII와 HTAB·MIME의 선택적 공백/따옴표 UTF-8·identity 대소문자만 정규화하고 비ASCII·압축·Location·Retry-After 거부는 유지한다. 원시 헤더 값 대신 거부 조건별 정적 오류를 기록한다. v1·v2·v3 계획·hash를 유지하고 본문·모델·요청 헤더·한도는 바꾸지 않는다. v4 로컬 검증 뒤 고정 경로의 실제 응답에서는 Content-Type 부재가 확인됐다. 이 누락 대응은 아래 v5에만 추가한다.

4-C-4 비교 후 진단 보완에서는 기존 status/count/bytes에 선택적 `headerDiagnostics`를 추가한다. MIME·encoding은 고정 enum으로만 분류하고 미등록 값은 `other`로 처리한다. 이름/값 문법 위반·HTAB·중복·쿠키는 개수로, Location/Retry-After는 존재 여부로만 남긴다. 원시 이름·값·쿠키·알 수 없는 MIME/encoding 문자열은 저장하지 않는다. broker가 정확한 키·타입·enum을 검증하고 복사하므로 합성 transport도 임의 자료를 보고서에 추가할 수 없다. 이는 응답 허용 조건·profile·본문·승인을 바꾸지 않는 관찰 보완이며, 과거 기록에 없던 원인을 소급해서 증명하지 않는다.

고정 바이너리 경로가 사라진 v4 시도는 승인 소비 뒤 준비 단계에서 실패했고 인증·upstream은 0회였다. 해당 소비 기록은 보존한다. 후속 `verifyReady`는 run의 claim 전에 파일 존재·형식·해시만 읽기 전용으로 확인하며 인증·프로세스·네트워크에 접근하지 않는다. 실패하면 새 승인 소비와 attempt 생성이 없고, 성공 뒤에도 최신 시간·취소·계획을 재검사한다. 실제 transmit의 기존 검증은 유지하므로 검사 이후 파일 변경까지 승인 미소비를 보장하지는 않는다. 바이너리 경로나 설정을 자동 대체하거나 사용한 승인을 복원하지 않는다.

고정 바이너리로 실행한 v4 진단 1회에서 HTTP 200 응답의 Content-Type 부재를 확인했다(`DECODE_CONTENT_TYPE_MISSING`). v5는 헤더가 없을 때만 기존 256KiB 응답 예산 안에서 접두어를 증분 판별하고, 원문 전체를 strict JSON/SSE 검증으로 전달한다. 명시적 MIME·encoding·도구·완결성·근거 제한과 모든 크기/시간 한도는 유지하며 실패 시 다른 파서로 재시도하지 않는다. 새 decoder/responseFormatPolicy를 v5 profile에 결합하고 구형 승인·hash를 보존한다. 별도 승인한 실제 v5 1회는 헤더 검사를 통과한 뒤 JSON 처리 실패로 종료됐으며 세부 원인은 미확인이다.

후속 JSON 진단은 원시 응답 없이 origin `response`/`sse`와 reason `syntax`/`depth`/`duplicate-key`/`unicode`/`sensitive-content`/`canonicalization`만 기록하도록 구현했다. 임의 문자열·원시 값·본문 조각을 기록하지 않으며 응답 허용 조건·기존 오류 code·profile/config/body hash와 기존 계획의 유효성을 유지한다. 이 관찰 보완으로 기존 실제 실패의 세부 원인을 소급 단정하지 않는다. 실제 v5에 사용한 886개 검증 이후 진단 보완까지 최종 전체 895개·lint·typecheck·build를 통과했다(실패/skip 0).

후속 민감정보 진단의 `sensitive`는 `pattern`·`area`·`usageField`·`usageShape` 네 고정 enum만 허용하고 기존 `json` 두 키는 유지한다. 기존 판정 문자열 `canonical(redactionView(parsed))`의 실제 정규식 일치 범위를 정적 영역에 귀속한다. known usage는 정확한 공식 응답/SSE 경로·허용 형태·redaction 투영까지 확인하며 임의 위치의 같은 키를 신뢰하지 않는다. 복수·불확실 결과는 `multiple`/`other`로 남기고 원문 필드명·값·일치 문자열·offset을 저장하지 않는다. own data property·정확한 키·enum 조합을 검증한 복사본만 기록한다. 분류기 실패·예외에도 원래 민감정보 거부가 유지되며 수용 조건·공개 오류 code·profile/config/body hash는 바뀌지 않는다. 907개·lint·typecheck·build 검증을 통과한 이 코드로 실제 진단 1회를 수행했다.

기존 `sensitiveAttribution` 열 고정 enum에 후속 `sensitiveMatches` 집계를 추가했다. 각 entry는 `pattern`·`region`·`reason`·`matchExtent`·`field`·`valueType` 여섯 고정 enum과 `count`만 가진다. 실제 canonical 문자열의 정규식 일치를 분류하고 서로 다른 경로라도 같은 조합이면 합산한다. 최대128회 일치·32개 조합으로 제한하며 더 관찰할 값이 있으면 `overflow`를 기록해 완전한 진단으로 표시하지 않는다. 원문 키·값·경로·일치 문자열·offset은 보관하지 않는다. 정확한 키·own data property·고정 enum·count 합계/한도·중복 조합을 검사한 복사본만 전달한다. 공식 metadata 이름을 진단 사전에 추가한 것은 그 필드의 응답 수용을 허용한 것이 아니다. 분류기 실패에도 원래 거부가 유지되며 수용 조건·공개 오류 code·profile/config/body hash는 그대로다. 집계 진단의 최종 전체 924개·lint·typecheck·build가 native 포함 통과했다(실패/skip 0, 약 68.1초).

인증 loader는 run adapter 내부에서만 호출한다. 다른 명령은 로그인 파일의 존재나 값을 조회하지 않으며 refresh·복제·변경과 환경 토큰 탐색을 하지 않는다. 인증은 부모 메모리에서 고정 목적지의 헤더에만 사용하고 입력·보고서·DB·로그·Codex 자식 환경에 넣지 않는다. 자식은 빈 HOME/CODEX_HOME과 단건 capability를 사용하며 사용자 설정·skills·MCP·원본/DB를 읽는 권한을 갖지 않는다. native binary·OS profile·허용 broker 연결·추가 실행 차단·guardian 정리를 확인해야 한다.

부모는 승인한 본문 바이트만 전달하며 작업당 최대 한 번, retry·redirect·fallback은 0회다. HTTP 취소·로컬 프로세스 종료는 원격 미접수나 서버 추론 중지를 보장하지 않는다. 불확실한 호출 뒤 승인을 복원하거나 재전송하지 않는다. 취소/무효화 generation과 명시 recover의 원본·명세·프로세스 증거 검사를 적용한다. 전달 예약 뒤 취소된 작업도 종료·모델 임시 디렉터리 부재를 다시 확인하며 정리가 불확실하면 `BLOCKED`로 남긴다.

완성 응답·조사 schema·전송 근거/줄·비밀 패턴·크기를 검사하고 raw/부분/거부 응답을 보고서나 DB에 보관하지 않는다. guardian은 stderr 16KiB와 stdout/stderr 합계 128KiB를 강제한다. 자식 종료 뒤 새로 만든 모델 임시 디렉터리의 inode/dev를 확인하고 빈 HOME/CODEX_HOME을 함께 제거한 다음 종료 증거를 남긴다. 루트 symlink나 다른 inode는 제거하지 않고 하위 symlink는 대상을 따라가지 않는다. 강제 중단·정리 불확실 상태에서는 잔류 내용 제거를 보장하지 않으며 `BLOCKED`로 보존한다.

v9의 추가 response JSON 수용은 별도 profile·새 승인을 요구하는 제한적 호환 정책이다. 추가 필드는 최대8개이고 root 이름은 ASCII 식별자1~64자로 제한하며 제어/prototype 키를 거부한다. 추가 묶음의 키를 포함한 canonical UTF-8 전체16KiB·256노드·깊이8 한도를 공유된 불변 상수로 강제한다(묶음 자체는 깊이0·노드1). 유한한 JSON 값만 허용하고 accessor·symbol·비표준 객체·순환 참조는 거부한다. 제외할 추가 원본도 숫자 별칭 없이 별도로 민감정보 검사하므로 알려진 metadata의 투영 규칙을 unknown 자료에 적용하지 않는다. 알려진 필드의 기존 검증과 원본 전체 민감정보·도구·완료·크기 제한을 유지하며 추가 자료는 보고서·상태·명령에 쓰지 않는다. 정적 거부 사유5개만 기존 response 진단에 추가하고 원문 키·값은 보관하지 않는다. 구현과 전체1005개·집중121개 검증을 마쳤으며 재생성한 v9 계획의 별도 승인 후 실제1회는 RESPONSE_METADATA로 실패했다. 기존 v1~v8 계약·hash는 보존하고 실제 추가 필드명·의미는 미확인으로 남긴다.

결과에는 실제/합성 검증 증거를 구분하고 schema 통과를 의미 정확성 보증으로 표시하지 않는다. 내용24시간·최초 terminal 감사30일·DB 수명의 소비 marker를 유지하며 원본/Git·DB·감사·실패 작업물은 임시 디렉터리 정리 대상이 아니다. 전체985개 검증 코드의 response 실제 진단은 SSE created 내부 response의 추가 필드5개로 거부됐다. 필수 누락은 없고 이름·의미는 미확인이며 이 결과를 이전 v8의 origin으로 소급 적용하지 않는다. 격리·인증 접근 passed와 cleanupConfirmed=true를 확인했고 독립 사후 감사에서 원본/Git33개·부모7개 identity·HEAD/base 보존과 관련 프로세스·sandbox 종료를 확인했다. 그 시점까지 upstream14회 실패·별도 전송 전 실패1회·소비 승인15개·자동 재시도0회였고 유효 보고서·responseHash는 없었다. HTTP200은 완성 응답·추론 성공의 증거가 아니다. 별도 v9 추가 JSON 호환 정책은 구현과 전체1005개·집중121개 검증을 마쳤다. 기존 v1~v8 계약·profile·hash는 보존한다. 이후 재생성한 v9 계획을 TTL10분으로 별도 승인해1회 호출했으나 RESPONSE_METADATA로 실패했다. 승인·attempt·전송 각1회·자동 재시도0회이며 원본/Git·프로세스 종료 감사는 passed다. [4-C-8 결과](history/stage-4c8-result.md)에 이력을 보존하며 회사 자료·실제 저장소·Slack·대상 실행·commit/push·PR/MR은 포함하지 않는다.

v6는 공식 `tool_usage` 경로에 한해 필수·선택 키와 정수만으로 된 전체 형태를 검증하고 민감정보 검사 대상의 숫자 별칭을 만든다. 임의 경로·문자열·추가 키·null은 이 예외에 포함하지 않는다. 모든 수치를0으로 제한하고 nonzero는 정적 `TOOL_USAGE_ACTIVITY`로 차단하는 것은 `tools=[]`를 위한 하네스의 추가 제한이다. 공식 문서의 집계0·선택 필드 생략은 도구 미실행을 증명하지 않으므로 실제 tool call/event/output 거부를 별도 유지한다. v1~v5 계약·hash는 보존하며 변경된 수용 정책은 새 profile·계획·승인을 요구한다.

후속 v7는 첫 SSE sequence0 또는1을 지원하되 이후 연속성·중복/역순/누락 차단을 유지한다. 정적 SSE 진단에 원시 이벤트·값·본문을 넣지 않으며 기존 도구·출력·완결성·근거·크기·시간 제한과 구형 v1~v6 계약은 보존한다. 실제 v6 오류만으로 sequence를 원인으로 단정하지 않는다. 이 변경의 최종 검증과 새 계획을 마친 뒤에도 실제 추가1회는 별도 승인을 요구한다.

`sse` 진단은 event/reason/sequence/position 네 고정 enum만 기록한다. v3 이상 로컬 decoder의 SSE_EVENT 오류에서만 생성하고 공개 오류 code와 v1·v2의 null 동작은 유지한다. 원시 ID·sequence 실제 수치·본문은 보관하지 않는다. broker가 로컬 decoder의 동결된 진단만 선택하고 getter를 실행하지 않는 own data property 검사와 고정 키·enum 검증을 거친 복사본을 남긴다.

후속 `sseEnvelope`는 root eventObject 키 검사 실패에만 추가하며 missing·unexpected의 고정 분류와 제한된 계수만 보관한다. 미등록 필드 이름은 other로 바꾸고 실제 키·값·ID를 남기지 않는다. root 최대128개·고유 조합32개, 계수 합계·overflow·고정 키·own data property를 검증한다. accessor·symbol·부정확한 형태는 진단에서 거부하고 getter를 실행하지 않으며 깊은 복사·동결을 거친다. broker는 로컬 decoder의 진단만 선택한다. 이 관찰 추가는 v3~v7의 응답 수용·오류 code·profile/config/body/envelope hash를 바꾸지 않는다.

새 `response` 진단은 RESPONSE_FIELDS 오류의 event4종·reason9종과 키 검사 실패 시의 제한된 envelope 관찰만 보관한다. 필수5·선택28·관찰용8개 고정 이름은 수용 권한과 구분한다. root128개·32조합·8종 값 형태·count/overflow만 전달하고 원문 키·값·ID·응답 조각은 기록하지 않는다. 정확한 own data property·enum·계수 검사, getter 미실행, 깊은 복사·동결을 적용하며 broker는 로컬 decoder에서 만든 진단만 선택한다. v8 허용 조건·공개 오류 code·승인에 결합한 profile/config/body/envelope hash는 그대로다.

v8 호환 예외는 첫 response.created root의 추가 필드 정확히1개에만 적용한다. boolean·ASCII 식별자1~64자·알려진 SSE/제어/prototype 예약 키 제외를 모두 만족해야 하고, 검증용 사본에서 제외한 뒤 필수3키와 내부 response를 엄격하게 검사한다. 필드 값은 동작에 쓰지 않으며 원본 전체 민감정보·중복 키·바이트/hash·원본 identity·도구·sequence·완료 검사는 그대로다. 다른 이벤트·중첩 response·직접 JSON에는 예외를 적용하지 않는다. 실제 필드의 이름·의미·ASCII 형태를 확인한 것은 아니며 일반 API 호환 정책이 ChatGPT endpoint schema를 보장한다고 주장하지 않는다. 새 v8 profile·계획·승인으로 분리하고 기존 v1~v7 계약을 보존한다.

### 단계 4-C-9의 로그인 유지 relay 검증 경계

첫 로그인 유지 실험은 등록 합성 SSE와 pinned native를 사용한 offline probe·전환 계획이었다. 해당 probe에서 실제 로그인 파일 조회·계정 확인·refresh·모델 호출은 수행하지 않았다. probe는 실제 credential loader·외부 HTTP transport·live 승인 저장소를 의존하거나 fallback으로 사용하지 않는다. 설치된 바이너리와 기존 설정을 변경하지 않고 빈 HOME·기능 비활성·OS profile·guardian으로 로컬 실행한다.

opaque relay 후보에서는 부모가 비공개 metadata·SSE 의미 순서·공급자 tool_usage를 직접 검증하지 않으며 원시 응답 전체 민감정보 검사와 부모/CLI text 비교도 수행하지 않는다. 이를 구형 응답 검증 통과나 공급자 도구 활동0으로 표시하지 않는다. `tools=[]`·로컬 도구 비활성·OS 차단과 CLI 도구 결과 거부, 최종 JSON의 schema·인용·줄·비밀 검사는 별도의 보증이다. 원시/부분/거부 응답은 저장하지 않으며 모델 임시 디렉터리의 종료 후 정리와 잔류 불확실성을 구분한다.

후속 요청으로 이 책임 변경을 고정한 새 profile·정책·DB/승인 namespace·보고서 계약을 구현했다. 기본 비활성 `readonly-relay-codex-v1`은 새 계획과만 결합하며 v9 승인이나 DB를 가져오지 않는다. 부모가 인증을 보유하고 정확한 승인 본문·고정 목적지·최대1회·retry/redirect/fallback0·TTL/generation·프로세스 종료를 강제하는 경계는 유지한다. 인증 조회 직전의 guard와 네트워크 직전의 단건 guard를 분리해 긴 preflight·인증 읽기 이후의 만료·취소도 차단한다.

응답 예산 보완은 새 `readonly-relay-codex-v2`·`codex-chatgpt-relay-v2`의 profile/hash에 전체4MiB와 `readonly-relay-reception-v1`을 고정한다. v9와 relay-v1의 config/profile/본문/계획 hash·256KiB 판정을 보존하고, 버전이 다른 config/payload/계획/승인 조합을 거부한다. 같은 선택의 본문이 같아도 기존 승인을 승격하거나 소비를 복원하지 않는다. 새 config 예시도 기본 비활성이며 별도 정확한 계획·TTL 승인을 요구한다. 실행 중 상한 증가·재시도·fallback은0이다.

원시 응답은 v1의256KiB 또는 v2의4MiB 전체 상한 아래 EOF까지 메모리로 수집한 뒤에만 자식에 전달한다. 최종 조사 JSON16KiB·SSE frame64KiB/2048개·CLI128KiB/stderr16KiB 한도는 별개로 유지한다. 상한 크기의 단일 초기화 버퍼를 사용하고 실제 길이만 hash·검증·전달하며, 초과 chunk 전체를 저장하거나 부분 전달하지 않는다. 이는 전체 프로세스 메모리의 OS 강제 상한을 뜻하지 않는다. 원문과 일반 JSON의 decoded 키/문자열, wire 순서의 문자열 조각 조합·최종 CLI JSON에 실제 token/account가 반사되면 정적으로 거부한다. 조각 상태는64개·JSON 깊이는16으로 제한하고 초과를 거부한다. 이는 고정된 반사 형태의 방어이며 base64·암호화·임의 변형 전체의 비노출 보증은 아니다. upstream 오류·원시 헤더·쿠키를 중계·보관하지 않고 인증 객체는 부모의 동결 사본으로 한정한다.

v2 수신 진단은 정확한 own data의 비음수 정수 계수8개와 EOF·고정 termination/failedLimit만 사본·동결해 보관한다. `receivedBytes`는 초과를 일으킨 chunk 전체를 포함할 수 있고 `bufferedBytes`는 보관량, `inspectedBytes`는 상한 내 wire 계수 관찰량이다. 관찰량을 JSON·인증 반사 검증 통과량으로 해석하지 않으며 EOF 전 계수는 prefix 관찰이다. 원문 키·값·ID·offset·임의 오류 문자열을 넣지 않고 observer 실패나 외부/과거 오류가 현재 한도 실패 증거를 만들지 못하게 한다. 진단은 승인을 대체하거나 실패의 자동 재실행 근거가 되지 않는다.

4MiB 선택 근거는 등록 합성 corpus와1/2/4MiB 후보의 오프라인 행렬·로컬 자원/취소 관찰이다. RSS·heap·external 관찰과 wire 버퍼 한도를 구분하고 공급자 원문 크기를 추정하지 않는다. 초기 메모리 관찰 실패와 수정 후 측정은 검토 이력으로 보존하며, 로컬 검증 통과를 실제 공급자 호환성·다음 호출 성공으로 표시하지 않는다. 실제 승인·호출·사후 감사 결과는 별도 실행 기록을 따른다.

단일 thread/turn·최종 JSON·선택 근거/줄·민감정보 검증과 EOF/raw hash·final text hash를 분리한다. `contractVerified.cliOutput`을 기존 response 검증과 같은 의미로 쓰지 않으며 `unverifiedResponseChecks` 다섯 항목을 profile·보고서·저장소에서 일치시킨다. operation55초 이후 native/HTTP/broker가 하나의 정리 대기5초를 공유한다. stream cancel이나 native 대기가 불확실하면 성공·추측 정리 없이 `BLOCKED`로 보존한다. 정리 후 `closed`가 기록돼도 최종 child/guardian/PGID·scratch 검사가 불확실하면 성공으로 판정하지 않고 `BLOCKED`로 남긴다. OS/파일 I/O가 정지한 상황까지 절대적인 벽시계 종료를 보증하지 않는다.

하네스의 DB·일반 로그·감사에는 원시/부분/거부 응답을 쓰지 않는다. 격리 Codex가 일시적으로 보유하는 내용은 native 임시 영역의 종료 후 제거와 함께 다루며, 강제 중단·정리 불확실에서 잔류 내용의 완전한 제거를 보증하지 않는다. 원본/Git·DB·감사는 임시 영역 정리 대상이 아니다.

각 새 검토 본문·hash를 `AWAITING_APPROVAL`로 고정한 뒤 사용자의 별도 TTL10분·1회·retry0 승인으로 실행했다. relay-v1 실제1회의256KiB 초과 실패와 소비 기록을 보존한다. 후속4MiB v2의 새 계획은 로컬1125개 회귀·독립 감사 후 별도 승인됐고 승인·사용·소비·attempt·dispatch·upstream 각1회, HTTP200·362,095byte EOF·유효 보고서·`REPORTED`를 확인했다. 원본/Git·코드/고정 자료 보존과 controller/guardian/child/PGID 종료를 사후 감사했고 원시 본문은 보관하지 않는다. 구체 단건 성공은 일반 공급자 호환성·의미 정확성·회사 보안 검토 통과가 아니다. 원격 추론 중지 여부는 확인할 수 없으며 승인 복원·재시도·실행 중 한도 변경은 하지 않았다. [예산 보완 실제 결과](history/stage-4c9-result.md#응답-예산-보완의-승인된-실제-단건-호출)와 [기준 계획](implementation-plan.md#단계-4-c-9-chatgpt-로그인-유지와-codex-응답-해석으로-전환)을 따른다.

### 개인 시험 저장소의 로컬 준비 경계

`personal-readonly-investigation-v1`은 비회사 개인 시험 저장소 한 개를 private 등록으로 지정하는 별도 입력·계획·승인 정책이다. 모델 입력에는 선택된 상대경로/줄·commit·질문만 넣고 절대 sourceRoot·Git/부모 inode와 전체 등록은 private payload에 한정한다. 등록 hash와 identity hash를 승인 snapshot에 결합하며 기존 합성 승인을 재사용하지 않는다. 명시적인 개인 저장소 지정은 회사 자료 처리 승인이나 외부 모델 전송 승인이 아니다.

reader의 FS는 필요한 Git 객체와 선택 파일의 bounded read만 제공한다. Git CLI·target import/스크립트·설치/검사·거래 API·네트워크·쓰기·Git config/hooks·alternate object store는 제공하지 않는다. leaf와 부모 identity·canonical path·단일 link·소유자를 확인하고 static symlink/hardlink·경로 탈출·선택 파일 dirty·index/HEAD/ref 변화를 거부한다. 단일 OS 사용자의 신뢰하는 하네스 코드와 파일 시스템을 전제로 하며 악성 동시 사용자에 대한 OS 격리를 주장하지 않는다. 감시 범위는 선택 파일과 실제 사용한 Git identity이며 전체 저장소가 clean이거나 검토됐다고 표시하지 않는다.

개인 adapter는 하네스에 고정된 입력 validator만 공통 relay-v2에 주입한다. 외부 등록·모델 출력에는 validator/함수·임의 endpoint·명령 옵션이 없다. native와 broker의 부모 인증·단건·4MiB/최종16KiB·EOF/반사 검사·종료 규칙은 유지하며 원시 응답/인증 비보관과 미검증5항목도 같다. 실제 개인 자료를 사용한 작업은 이번 준비에서 `AWAITING_APPROVAL`과 승인/소비/attempt/dispatch0을 유지한다. 가짜 전송·합성 native 검증의 성공을 실제 개인 조사나 의미 정확성 검증으로 바꾸지 않는다. [준비 결과](history/stage-4c10-result.md)를 참조한다.

### 개인 수집 v2의 변환·검사 경계

등록/계획 v2의 별도 수집 profile/hash는 원본 파일64KiB·전체 view64KiB·발췌32KiB·근거 합계64KiB를 고정한다. 기존 relay-v2 profile/hash와 legacy fileBytes32KiB, 개인 v1의 원문 거부는 바꾸지 않는다. 새 수집 snapshot이 실제 원본 권한이며 기존 전송 profile이 이 확장을 승인했다고 표시하지 않는다. 새 질문/범위/변환 정책에는 새 계획과 승인이 필요하다.

원문 전체 민감 검사의 실패는 계속 `rejected`다. 새 계약은 그 실패를 성공으로 바꾸지 않고, 고정 패턴 전체를 줄 보존 마커로 가린 별도의 view를 생성한다. 동일한 전체 검사를 다시 통과한 view만 근거로 사용한다. 미완성 private-key 블록은 EOF까지 가려 header 제거 뒤 비밀 본문이 남지 않게 한다. 중복/겹침을 합치고 매치 관찰1024회·마스크128개·크기를 제한한다. UTF8/binary·경로·Git 실패와 잔존/한도 초과는 거부한다.

private proof는 source/view hash·바이트·줄수·고정 검사 상태와 마스크 줄 범위만 저장한다. 매치 값·조각·자유 오류·원문/전체 view는 저장하지 않는다. 모델에는 안전 발췌·view hash·마스킹 고지만 전달하고, 가려진 내용을 원본으로 복원하거나 추측하지 않게 한다. 변환 후 view가 같아도 raw source 변경은 guard에서 차단한다. 보고서의 collection metadata와 planHash는 별도 수집 계약을 식별하며 실제 원문 민감 검사 통과나 의미 정확성을 주장하지 않는다.

패턴 검사는 모든 비밀/개인정보의 완전한 판별이 아니며 마스킹으로 회사 자료 처리 승인을 대체하지 않는다. 실제 개인 자료의 새 계획은 로컬 준비와 승인0 상태에서 멈추며 별도 명시 승인 전 인증·모델·외부 전송0을 유지한다. [검증 범위](history/stage-4c11-result.md)를 따른다.

### 새 시간·프레임 실행 예산의 권한

새 `readonly-relay-execution-budget-v1`의 시간·frame 확장은 기존 relay-v2 profile의 권한이 아니다. 별도 v3 config/profile·개인 등록/입력/계획과 승인 hash에 정확한 budget을 결합하고 기존55초/2048 기본 계약과 수집 v2의 검사/해시를 보존한다. 임의 수치·혼합 버전·실행 중 자동 확장·소비 승인 재사용을 허용하지 않는다.

service·adapter·collector·native idle·guardian·broker의 응답 대기와 총 operation+정리는 같은 명세를 사용한다. 긴 실행 예산이 정리를 무한 연장하지 않도록 정리5초를 공유하며, 종료/원본 보존 증거가 불확실하면 성공 처리하지 않는다. native guardian의 추가 IPC는 고정 tuple을 검증하고 알 수 없는 예산을 거부한다. EOF 전에 받은 내용은 자식으로 전달하지 않으며 byte-only 경계 관찰을 검증된 SSE 이벤트로 설명하지 않는다.

전체4MiB/frame64KiB/깊이16/최종16KiB/native 출력 합계128KiB/stderr16KiB·민감정보·인증 반사·원문/부분 응답 비보관을 유지한다. 구형 개인 v2의 원본 거부와 view 전체 재검사를 그대로 사용한다. 새 보고서의 실행 예산 고지는 의미 정확성·전체 호출 그래프·원격 추론 중지의 보증이 아니다. 합성 clock·메모리 검사와 실제 지연 native fake의 검증 범위를 구분한다.

이번 준비는 실제 로그인 정보·상태/refresh·모델·공급자 전송0에서 끝낸다. 정확한 입력·고정 예산·만료·원본/코드 hash와 DB의 승인/사용/소비/attempt/dispatch0을 검토한 새 `AWAITING_APPROVAL` 계획만 만들며 후속 실제 호출은 구체 TTL·최대1회·자동 재시도0 승인이 필요하다. [4-C-12 결과](history/stage-4c12-result.md)를 따른다.

### 오프라인 이전 점검의 접근 경계

`migration-check`는 회사 자료 처리나 인증 사용 승인을 받지 않는다. 전체 진단 입력은 정확한 키의 비활성 relay 설정과 비공개 저장 경로뿐이며 저장소·질문·계정·인증 경로·임의 명령·목적지를 받지 않는다. 알려진 인증/저장소 metadata 경로는 파일 접근 전에 거부한다. 지정한 진단 설정은 8KiB 이하의 현재 사용자 소유 0600 단일 일반 파일과 0700 부모를 요구한다. 경로 구성 요소의 symlink, hardlink, 권한·identity 변경을 거부하며 JSON 중복 키와 잘못된 UTF8도 수용하지 않는다.

별도 부분 입력 `offline-migration-partial-check-v1`은 정확히 `version`·`enabled:false`·`runtimeDirectory`만 받는다. 전체 입력에서 relay나 native 경로를 빠뜨려 부분 모드로 우회할 수 없다. 같은 설정 파일·경로·권한 검사를 적용하고 설정/런타임/하네스 겹침을 거부한다. 부분 service의 포트에는 native·sandbox 파일 조회가 없으며 해당 경로의 메타데이터 접근도 수행하지 않는다. 부분 조건이 모두 통과해도 전체 `status:blocked`·종료 코드 1·권한 플래그 false를 유지하고, 남은 검사와 안내는 실행 권한이나 자동 후속 동작이 아니다.

native 파일은 고정 기준 hash와 이름·크기·소유·권한·Mach-O ARM64 헤더를 검사하고 512MiB 이내에서 읽어 해시를 계산한다. 실행·로그인 확인/refresh·네트워크는 없다. 런타임 경로와 `/usr/bin/sandbox-exec`는 metadata만 확인하며 디렉터리 내용 열거·기존 DB 접근·쓰기 시험·권한 변경을 하지 않는다. 경로·원시 환경변수·설정 본문·원시 오류는 결과에 복제하지 않는다. 지정 파일을 다른 이름으로 위장했을 때 내용의 성격을 사전에 모두 판별한다는 보장은 하지 않는다.

pnpm의 특정 버전 고정은 요구하지 않으며 정상 실행기 선언과 관찰 버전만 기록한다. 누락·잘못된 선언은 자원 접근 전에 차단하고, 선언 확인을 실행기 신원이나 호환성 증명으로 사용하지 않는다. 부모·런타임 디렉터리의 identity 비교는 장치·inode·유형/권한·소유자/그룹을 유지한다. 디렉터리 `nlink`는 하위 디렉터리 생성·삭제에도 바뀌므로 교체 기준에서 제외하며, 일반 파일의 hardlink 거부와 읽기 전후 `nlink` 일치 검사는 유지한다.

결과의 통과는 검사한 시점의 정적 관찰이며 ACL·저장 용량·실제 쓰기·sandbox 동작·회사 정책 충족을 증명하지 않는다. 항상 `liveReady=false`, `executionAllowed=false`, `approvalCreated=false`이고 기존 승인/소비 상태와 무관하다. 이후 회사 저장소 읽기나 외부 전송은 별도 회사 정책과 구체 계획을 따라야 한다. 설치 준비 및 셸의 stdout 보관은 진단 자체의 무쓰기 범위와 구분한다.

### 회사 읽기 전용 준비의 승인 경계

`company-readonly-policy-v1`은 `enabled:false`와 운영자가 확인한 로컬 읽기/보관 선언만 받는다. 미확인 상태·정책 참조 부재·보관 기간 미정이면 대상 파일·경로 메타데이터를 보기 전 거부한다. 선언은 회사 승인 시스템의 검증이 아니며 기본 예제를 그대로 실제 회사 접근 허용으로 사용할 수 없다. 확인된 회사 범위를 등록의 단일 저장소·commit·파일/줄에 반영하는 것은 운영자의 책임이다.

`company-readonly-registration-v1`과 `company-readonly-preparation-v1`은 개인용 등록·승인·live 전송 계약과 별개다. 기존 수집 v2의 제한된 reader만 내부적으로 재사용하며 회사 등록을 개인 승인으로 변환하지 않는다. 회사용 source/store 포트에는 인증·native·네트워크·승인 생성·dispatch 기능이 없다. `AWAITING_APPROVAL`은 자료 검토 대기를 뜻하고 후속 실제 전송에 사용하려면 제공자·계정·자료 전송·보관 정책을 확인한 새 계약과 계획이 필요하다.

정책·등록은 소유자 `0600` 파일과 `0700` 부모, 데이터는 별도 `0700` 전용 디렉터리를 요구한다. 입력/대상/하네스/데이터 겹침과 링크를 거부하고 외래 DB를 열어 쓰지 않는다. raw source나 전체 안전 view를 복제하지 않으며 선택 근거·질문은 기한이 있는 private payload에만 보관한다. CLI 기본 출력에는 내용·경로·정책 참조를 넣지 않는다. 본문 최대24시간/감사 최대30일 범위 안에서 명시한 회사 보관 기간을 적용하고 취소는 본문을 제거한다. 호출 시점의 논리적 만료·삭제이며 자동 청소/백업·물리적 삭제 보증이 아니다.

Node 권한 worker는 상속 인증 환경·네트워크·추가 프로세스·대상 쓰기를 허용하지 않는다. Node에 부모 metadata만 허용하는 권한이 없으므로 기존 경로 재검증을 유지하기 위해 전체 읽기 권한을 제공하며, 실제 파일/경로/바이트 접근은 기존 수집기 코드로 제한한다. 따라서 읽기 권한의 OS 격리·임의 코드 실행 격리·악성 호스트 방어를 제공하지 않는다. 합성 검증 통과와 실제 회사 자료 처리 승인·의미 정확성·공급자 호환성은 별도로 기록한다.

### 검토용 Git 사본의 실험 경계

[4-C-16 사본 설계](history/stage-4c16-result.md#당시-사본-설계)는 테스트가 만든 합성 객체만 사용하며 실제 exporter·회사 자료 추출을 제공하지 않는다. 기존 판독기·계약·한도를 바꾸지 않고 같은 commit과 선택 경로를 검증한다. guard의 대상은 사본이며 원본의 이후 변경·현재 HEAD/index·전체 저장소 상태를 보증하지 않는다. OID 일치도 회사 출처·작성자 신원·서명의 인증과 구분한다.

원본 OID를 보존하는 실제 사본에는 선택 원문, commit 본문과 비선택 형제 이름을 포함한 tree metadata가 남는다. 마스킹된 검토 payload로 취급하지 않으며 별도 보관/정리 범위를 적용해야 한다. 회사용 DB의 TTL/prune은 사본을 삭제하지 않는다. 실제 공급/추출 방식은 당시 미구현 후속안이었으며 현재 사본 생성기 개발은 중단하고 아래 원본 직접 읽기 설계로 전환했다.

### 회사 Git 선택 읽기의 경계 — 합성 파일 판독기까지 구현

사본 생성기 개발을 중단하고 원본의 직접 읽기를 위한 [새 회사 전용 계약](design/company-git-range-reader-design.md)을 설계했다. 큰 pack의 물리적 크기와 실제 구간 읽기량은 별도 상한이며 작은 index 전체와 필요한 객체/의존 base를 검증한다. 전체 pack checksum·미조회 객체는 `not_checked`다. CRC와 index/trailer 값의 일치를 전체 무결성이나 출처 인증으로 설명하지 않는다. 비선택/과거 delta base도 복원 과정에서 읽힐 수 있으나 raw 내용은 디스크/근거/로그에 저장하지 않는다.

기존 v1의 전체 Git hash 대신 새 구간 proof·profile·계획 버전을 요구한다. 자동 fallback·계획/DB 재사용·한도 자동 상향은 없고 기본 비활성·전송/실행 false를 유지한다. 최초 조회/최종 guard의 공통 예산, FD/경로/부모 대조와 부모 supervisor가 필요하다. 관리 buffer·V8 old-space·RSS 측정 목표는 서로 다르며 OS 메모리 격리로 표시하지 않는다.

1차 구현은 메모리 기반 byte codec과 공통 논리 예산에 한정한다. 호출자는 모든 I/O·할당·cache 소유권을 등록하고 단조 시간을 공급해야 하며, 출력 buffer나 view를 보유하는 동안 memory lease를 유지해야 한다. 이미 전달된 입력의 할당과 등록하지 않은 JavaScript/native 내부 메모리까지 통제하지 않는다. 새 byte proof는 허용된 metadata 구조·hash·의존 관계의 정합성을 검사할 뿐 실제 파일 관찰·회사 승인·출처를 인증하지 않는다. 두 pass에서 같은 proofHash가 나와도 누적 예산 snapshot은 별도이며, 최종 repository proof에 함께 결합하는 단계는 미구현이다.

1차 기록은 [codec 결과](history/stage-4c17-codec-result.md)를 따른다. [2차 파일 판독기](history/stage-4c17-reader-result.md)는 합성 저장소에서 실제 위치 지정 읽기, 경로·FD·부모·부재·pack 목록 대조, commit/tree/작업 index 해석과 두 pass의 새 읽기·proof 비교를 검증했다. symlink·hardlink·비정규 파일·작업 중 교체를 관찰하면 거부하며, pack 전체 읽기나 실패 후 다른 공급원으로의 자동 재시도는 없다. 명시적인 인증·설정 경로는 내용 읽기 전에 차단하고 alternate object store 참조 파일은 metadata로 존재를 확인해 거부한다.

내부 source API의 입력 검증은 회사 승인 gate가 아니다. 2차 당시 회사용 v2 등록/준비·safe-view·DB/CLI 연결은 없었으며, 이후 연결과 부모 supervisor의 검증 범위는 [3차 통합 결과](history/stage-4c17-integration-result.md)를 따른다. 기존 회사 명령·등록 v1은 자동 전환하지 않았다. metadata 전용 source의 성공 반환에는 raw commit/tree/base/source 본문이 없다. 관찰 결과는 파일 시스템의 원자적 snapshot이나 OS 읽기 격리가 아니며 최종 관찰 후 변경까지 보증하지 않는다. byte proof 단독 parser와 신뢰하는 판독기가 실제 읽기에서 만든 관찰을 구분한다.

공통 예산은 실제 I/O와 buffer 소유권에 연결했다. 구간 proof는 동일 읽기 구간을 중복 제거하지만 예산은 반복 호출을 모두 차감한다. 내부 API 자체의 실제 단조 시각 검사는 동기 작업을 선점하지 않는다. close 오류는 닫힘을 확정할 수 없으므로 FD 계수를 유지하고 실패하며 같은 FD 번호를 다시 닫지 않는다. 불확정 자원 정리는 worker 종료 확인이 필요하다. 3차 회사 준비 v2의 종료 정책과 메모리 측정 범위는 위 통합 결과를 따르며 OS RSS 상한으로 취급하지 않는다.

후속 [읽기 단위 계약](design/company-git-range-read-unit-design.md)은 별도 reader-v2/profile/guard hash·byte-proof-v2·source-v2로 합성 구현한다. 각 단위 시작/끝과 pass 최종에는 전체 경로를, chunk 전후에는 leaf/FD를 확인한다. 일시적으로 조상이 바뀌었다 단위 끝 전에 복원되면 관찰하지 못할 수 있으므로 기존 reader-v1과 동등하지 않다. 새 요청/hash·budget identity·증거 버전은 분리하며 기존 회사 준비 명령이나 승인/DB로 자동 선택하지 않는다. 후속 회사 준비 v3는 동일 회사 정책 gate와 별도 등록/계획·DB·worker·진단을 연결한다. v3 등록은 새 profile/guard hash를 모두 요구하고 worker 입력·시작 기록·runtime binding에도 결합한다. 구형 DB를 이름만 바꾸어 사용하거나 구형 등록/증거/진단을 받아들이지 않는다. 정리 실패 시 준비를 보관하지 않고 최초 실패 진단을 보존한다. 불확실 결과는 자동 재시도 없이 같은 ID로 조회한다. [합성 통합 결과](history/stage-4c17-company-v3-result.md)는 회사 승인이나 OS 읽기 격리를 제공한다는 뜻이 아니며 실제 회사 적용은 별도 명시적 단계다.

공통 경로 순회 개선은 같은 pathname prefix의 반복 Git tree 요청을 묶는다. 기존 parser가 선택 항목 뒤의 잘못된 entry까지 전체 tree를 검사하며, 반환하는 OID/mode metadata 외에 본문은 즉시 해제한다. 각 실제 I/O의 open/unit/chunk/final guard와 매 pass의 새 읽기를 유지하고 기존 profile/guard hash·수치 상한을 바꾸지 않는다. 반복 호출이 줄어 syscall 순서·일시적 변경을 우연히 관찰하는 횟수까지 동일하지는 않으며 연속적 경로 동일성이나 원자적 snapshot을 주장하지 않는다. 회사 자료 재접근 없이 독립 합성 검증만 수행한다. [개선 결과와 한계](history/stage-4c17-tree-traversal-result.md)를 따른다.

회사 준비 v3의 일반 실패 진단은 53개 고정 오류 코드만 허용한다. task ID에 결합된 단일 완결 프레임을 기존 64KiB stderr 한도 안에서 해석하며, supervisor가 중단하지 않은 worker의 종료 코드 1·signal 없음·close를 확인한 때만 `workerFailureCode`를 보관한다. 성공 출력과의 충돌은 거절하고 budget 진단의 오류 코드와 다르면 새 코드를 버린다. getter·proxy·오류 message/stack·임의 코드 문자열은 기록하지 않는다. 새 코드가 있는 진단 record-v2와 없는 기존 record-v1을 엄격히 구분하며 원래 audit 기한·0700/0600·위치와 hash 결합·명령 기반 정리를 유지한다. 일반 오류 진단은 정책 승인·자료 무결성 증명·재시도 근거가 아니며 과거 원인을 소급 복원하지 않는다. 합성 검증 범위는 [4-C-21 결과](history/stage-4c21-result.md)를 따른다.

소스 거부 분기는 판독기가 생성한 `INVALID_SOURCE` 오류 identity에 WeakMap으로만 결합한다. 외부 오류의 property·message·stack에서 분기를 가져오지 않으며 원본 경로·OID·행번호·본문을 보관하지 않는다. 고정9분기를 가진 새 worker frame-v2와 diagnostic record-v3는 `workerFailureCode=COMPANY_GIT_RANGE_INVALID_SOURCE`일 때만 허용한다. 기존 frame-v1과 혼합/중복되면 진단을 거부하고, 종료/기한/출력 및 budget 진단 우선순위는 유지한다. 기존 record-v1/v2의 필드와 hash, 모든 계약·수치 한도와 보관 조건은 보존한다. 안전 view·발췌 오류도 이 일반 코드로 합쳐질 수 있으므로 Git 원본 손상의 증거로 확대하지 않는다. [분기 검증 결과](history/stage-4c22-result.md)를 따른다.

### 회사 준비에서 모의 조사로 넘어가는 경계

`company-investigation-*`는 회사 v3 준비와 분리한 모의 조사 계약이다. 준비 중인 자료의 상태는 전송 승인이 아니며 새로운 계획 hash·OS 소유자·명시 TTL에 대해 별도의 **모의 호출만** 승인한다. 계획과 승인에는 `mode:mock`, `local:fixed-response`, `authentication:none`, 전송·실행 false가 고정된다. live 설정이나 임의 모델/목적지를 받지 않으며 기존 개인 승인·DB·전송 입력으로 변환하지 않는다.

계획·승인·호출 직전·완료 경계에서 준비 상태/기간/내용과 회사 v3 source를 확인한다. 입력에는 검토 대상으로 선택한 안전 근거만 담고 원본 root·FD/identity는 로컬 payload에 남긴다. 기존 판독기의 두 pass, 경로/민감정보/한도와 일시적 변경 관찰 한계를 유지한다. 검증은 각 시점의 관찰이며 지속적인 snapshot이 아니다.

단건 승인 소비와 dispatch 예약은 SQLite 트랜잭션으로 각각 먼저 확정한다. dispatch 계수는 예약 횟수이며 프로세스 중단 시 모델 함수가 실제 실행됐다는 증거가 아니다. 자동 재시도나 승인 복원이 없고 같은 준비의 재계획도 기존 작업을 반환한다. 취소·만료·중단 불확정 이후 늦은 응답은 보고서로 보관하지 않는다. 복구는 불확정 실행을 `BLOCKED`로 남기며 자동 호출하지 않는다.

준비의 원래 본문/감사 기한을 상속한다. 모의 승인 TTL은 본문 기한을 넘을 수 없고 payload와 보고서가 함께 삭제된다. 응답은 기존 16KiB JSON·민감정보·제공된 근거/줄 범위를 검증한다. `responseHash`는 검증한 `result`의 canonical JSON hash이며 raw 응답 hash가 아니다. 모의 응답의 의미 정확성·실제 회사 정책·공급자 호환성은 미검증이다.

DB 사전검사와 실행은 최소 환경의 별도 Node 권한 child에서 수행한다. 네트워크·추가 child/worker·addon·WASI·inspector를 허용하지 않고 새 조사 store와 필요한 기존 준비 store에만 쓰기를 허용한다. source는 읽기 전용 코드로 접근하며 OS 읽기 격리라고 주장하지 않는다. V8 old-space128MiB는 RSS 상한이 아니다. 전체 CLI 작업 기한은 사전검사를 포함해 run125초, 나머지30초이고, 비동기 실행 supervisor는250ms 유예 후 SIGKILL을 요청하며 close를 확인한다. 부모 생존과 OS 신호 처리에 의존한다. 상세 검사와 한계는 [4-C-18 결과](history/stage-4c18-result.md)를 따른다.

### 회사 전송 계약과 실행 경계

`company-relay-*`는 별도 회사 입력/계획/승인/DB를 사용한다. 준비·모의·개인 승인은 실제 전송 권한이 아니다. 기본 비활성 선언에는 회사 전송 허용과 제공자 조건 확인, 계정 ID hash, 고정 relay-v3 설정을 결합한다. 이는 운영자 선언이며 독립적 정책 검증이 아니다. 같은 계획 hash·OS 소유자·원래 기한의 단건 승인을 소비한 후에만 실제 어댑터를 구성한다. 인증 구조를 검증한 다음 계정 hash를 확인하고 전송 예약을 먼저 commit한다. 본문·설정·계정·원본 변경은 기존 승인을 재사용하지 못한다.

preflight·비실행 명령은 최소 환경과 Node 권한 모델을 유지한다. 명시적 run은 현재 Node 권한 모드가 fsync를 막기 때문에 기존 relay와 같은 신뢰 controller로 실행한다. controller는 OS 파일/네트워크/프로세스 권한을 갖는다. 여기에 회사 source의 OS 읽기/쓰기 격리를 주장하지 않는다. native child는 기존 SBPL·broker·guardian을 사용하며 대상 코드 실행이나 임의 명령 포트를 제공하지 않는다. 이 변경은 기존 모의 worker의 권한을 넓히지 않는다. 짧은 전용 IPC 위치는 대상 겹침을 검사한 뒤 부모가 만들고, 종료가 확인된 소유 디렉터리가 비었을 때만 제거한다.

원래 payload/audit 기한과 relay-v3 예산을 유지한다. 관리되는 review 사본에는 정확한 요청과 검증된 결과만 쓰며 fsync를 요구하는 승인 원장은 SQLite에 둔다. 비실행 명령도 만료된 사본과 종료된 감사 파일을 정리한다. scratch·종료 불확정·알 수 없는 산출물은 감사 기한 이후에도 보존할 수 있으며 `preservedUncertainArtifacts`로 알린다. 백그라운드 삭제, 강제 RSS 상한, 원자적 source snapshot, 원격 처리 취소를 보장하지 않는다. 실행 중 JSON 설정 수정은 즉시 취소가 아니므로 cancel을 사용한다. 실제 인증/native/모델과 회사 자료를 제외한 이번 검증의 상세 범위는 [4-C-19 결과](history/stage-4c19-result.md)를 따른다.

인증 반사 진단 보완은 기존 차단 조건을 완화하지 않는다. relay-v3의 `call-report.json`에만 선택적으로 `reflectionDiagnostic`의 고정 version/scope/match/credential enum을 남긴다. 값·조각·길이·위치·원시 응답은 보관하지 않으며 현재 동기 검사 오류의 내부 결합만 인정한다. 기존 reception 11필드, 공개 오류, 구형 보고서·hash·예산·64상태 한도와 EOF/반사 검사 전 자식 전달 금지는 유지한다. 조각 누적 진단만으로 오탐이나 실제 노출을 확정하지 않는다. 합성 재현과 검증 범위는 [4-C-20 결과](history/stage-4c20-result.md)를 따른다.

### 회사 수정안의 검토 전용 승인

`company-change-review-v1`은 선언된 수정안의 검토 기록만 만든다. 기존 회사 준비·조사·relay·합성 실행 승인/DB를 공유하지 않는다. `APPROVED`도 `scope:review-only`, `usedAt:null`, `executionAllowed:false`이며 소비·파일 적용 API가 없다. 실제 원본·Git 상태는 확인하지 않았음을 `sourceVerification:not_run`으로 표시하고 후속 실행 승인의 근거로 자동 승격하지 않는다.

정확한 입력 hash·소유자·원래 기간·한도를 계획 hash에 묶고 전체 제안은 별도 private payload에 둔다. 변경 전 hash·브랜치·index hash도 입력 선언이다. 입력 JSON의 경로/내용 제한과 민감정보 검사를 통과해도 실제 파일 존재·권한·원본 일치·정책 승인을 증명하지 않는다. 사용자 입력의 경로 문자열을 파일 접근이나 명령으로 사용하지 않는다.

새 검토 계약은 본문 24시간·감사 metadata 30일, 승인 1~60분을 사용한다. 원래 본문 기한보다 긴 승인은 거부하며 동일 승인 재요청·조회로 기한을 연장하지 않는다. 감사 기록을 삭제한 뒤에도 본문·경로 없는 작업 ID hash와 계획 hash의 최소 중복 표식은 DB 수명 동안 보존하며, DB 폐기 뒤에는 중복 차단을 보장하지 않는다. 입력 원본 파일은 관리 대상이 아니고, 취소/만료 정리는 전용 DB 본문과 관리되는 검토 사본에 한정한다. 만료 본문을 다시 읽어 정리하지 않는다.

worker는 최소 환경과 명시한 입력·전용 runtime·하네스 실행 코드의 읽기, runtime 쓰기 권한만 받으며 네트워크·추가 프로세스는 허용하지 않는다. 부모 CLI의 전체 조상 metadata 전후검사와 worker/store의 canonical private 부모·파일/sidecar identity 검사는 역할을 나눈다. 루트까지의 조상 inode를 store 단독으로 검증하는 기존 v3 저장소와 보장 범위가 다르며, 일시적인 같은 OS 사용자의 경합까지 막는다고 주장하지 않는다. 기존 v3의 검사나 계약을 변경하지 않는다.

## 7. 회사 자료와 비밀정보

회사 계정·저장소 연결 전에 AI 제공자, 모델, 실행 위치, 전송 가능 자료, 보관 기간과 감사 요구를 회사 정책에 따라 확인한다. 회사 승인이 없으면 합성 데이터로 계속 개발한다.

- 회사의 소프트웨어 반입 절차를 따른다. 하네스의 범용 코드만 회사 환경으로 가져가고, 회사 코드·설정을 개인 원격 저장소로 보내지 않는다.
- 실제 토큰, 사용자 설정, SQLite, 승인 기록, 원문 메시지, 보고서, 로그와 worktree를 커밋하지 않는다.
- `.env.example`과 fixture에는 명백한 가짜 값만 사용한다. 실제 회사 코드, 비공개 대화와 고객 자료를 합성 fixture로 위장하지 않는다.
- 자격증명은 승인된 비밀 저장소에 두고 필요한 프로세스에만 제공한다. 개인·회사 계정의 자격증명, 캐시와 보고서를 분리한다.
- 모델에는 작업에 필요한 최소 자료만 보낸다. 토큰·키가 입력, 오류 메시지, diff, 보고서와 로그에 포함되지 않도록 검사한다.
- 보고서와 실행 로그도 회사 정보를 포함할 수 있다. 저장 위치·열람 권한·마스킹·보관·삭제 정책을 정한다.
- 단계 2에서는 메시지와 스레드를 메모리에서 처리하고 알려진 비밀 패턴과 지원하는 이메일·전화번호 패턴을 마스킹한다. 수신 DB에는 본문이나 첨부 내용을 쓰지 않는다. 이 패턴 검사는 모든 개인정보를 판별하지 못하므로 실제 회사 자료 처리의 승인 근거로 쓰지 않는다.
- 단계 2 수신 기록에는 `retentionHours` 1~168시간, 기본 24시간을 적용하고 수신·조회·정리 시 만료 자료를 제거한다. 이벤트 중복 키, 원본 ID·revision·삭제 marker는 DB 수명 동안 유지하며 재전달된 이벤트의 중복 처리를 막는다. 최소 metadata는 보관 기한 뒤에도 남으므로 회사 승인 시 이 범위와 DB 폐기 정책을 함께 확인한다.
- SQLite의 논리적 삭제는 백업·파일시스템·디스크의 물리적 완전 삭제를 보장하지 않는다. DB 폐기 후에는 과거 중복·순서 보존도 보장하지 않는다. CLI 출력을 별도 파일로 내보낸 경우에는 사용자가 정한 보관 정책을 적용한다.
- `.gitignore`는 커밋 실수를 줄이는 수단일 뿐 접근 통제나 유출 방지 장치 전체를 대신하지 않는다.

Gmail·Calendar·Drive는 후속 선택 기능이다. 연결된 계정이 있다는 이유로 전체 자료를 읽지 않는다. 읽기 범위와 보내기·일정 변경·파일 수정·공유 권한을 각각 정의한다.

## 8. 취소, 실패와 감사 기록

실행 전 취소는 대기 작업을 종료한다. 실행 중 취소는 새 동작을 막고 실행 중인 프로세스를 종료한 뒤, 이미 바뀐 파일과 남은 영향을 보고한다. 취소가 이미 보낸 메시지나 원격 변경을 되돌린다고 가정하지 않는다.

실패와 재시작 때 작업 상태, 잔여 diff, 승인 사용 기록을 보존한다. 검사별로 `passed`, `failed`, `not_run`과 이유를 남긴다. 재개는 현재 상태와 승인 범위를 확인한 후 결정하며 자동으로 반복 실행하지 않는다.

감사 기록에는 누가 어느 계획을 승인했는지, 어떤 정책 검사를 통과·실패했는지, 무엇을 실행했고 어떤 결과였는지를 남긴다. 원문 대화·코드 전문·비밀값을 무조건 기록하지 않는다.

## 9. 보안 검증의 완료 조건

다음 경계는 실제 실패 테스트로 확인한다.

- 승인 전 대상 파일 변경과 대상 스크립트 실행이 없음.
- 비허용 경로·symlink·비밀 파일이 모델 입력과 로그까지 도달하지 않음.
- 외부 자료의 악성 지시와 잘못된 모델 JSON이 권한 변경·명령 실행을 만들지 못함.
- 만료·취소·위조·중복 승인, 변경된 계획·커밋·요청 revision을 거부함.
- 취소·재시작 후 자동 재실행이 없고 잔여 작업물이 보존됨.
- 별도 허가 없는 메시지 전송·push가 없고, 대상 저장소 작업에 PR/MR 생성 경로를 제공하지 않음.
- 승인 범위 밖 변경과 실패·미실행 검사를 성공으로 보고하지 않음.

단계 3-A의 기록용 승인, 단계 3-B의 합성 격리 진단, 단계 3-C의 독립 합성 실행, 단계 3-D의 합성 제어·복구, 단계 4-A의 합성 답장 전용 승인, 단계 4-B-1의 오프라인 HTTP 계약 진단과 단계 4-B-2의 별도 live 승인을 구분한다. 실제 검증 범위는 각 결과 문서에서 `passed`, `failed`, `not_run`으로 기록한다. 기존 조사 실행 포트는 항상 거부한다. 위 초기 계약은 실제 회사 저장소 실행이나 자동 업무 답장으로 연결하지 않는다. 별도 Slack 자동 분석은 메시지·스레드 분석에만, 회사 로컬 적용은 새 `company-local-write` 승인 범위에만 적용한다. 실제 Slack 게시 검증은 별도 승인된 고정 단건 시험으로만 기록한다. 합성 검증을 회사 보안 검토 통과로 표현하지 않는다. 상세 수용 테스트는 기준 계획서에서 관리한다.

