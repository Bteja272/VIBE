"use client";

import { useEffect, useRef } from "react";

import { Vector3, type Group } from "three";

import { useFrame } from "@react-three/fiber";

import { RoundedBox, Text } from "@react-three/drei";

import type { Room3dEnvironmentProps } from "@/components/room-3d-environment-types";
import type {
  SeatPosition3D,
  SpatialParticipant,
} from "@/src/lib/spatial-layout";

interface Seat3dProps {
  seatId: string;

  position: [number, number, number];

  rotation: [number, number, number];

  occupied: boolean;

  canMove: boolean;

  onClick?: (seatId: string) => void;
}

interface Avatar3dProps {
  participant: SpatialParticipant;

  position: [number, number, number];

  bodyRotationY?: number;

  isCurrentUser: boolean;

  selected: boolean;

  hasUnreadDm: boolean;

  onClick?: () => void;

  bubble?: string;

  onBubbleClick?: () => void;
}

interface AvatarStyle {
  body: string;

  head: string;

  accent: string;
}

const AVATAR_MOVE_SPEED = 1.85;
const AVATAR_ARRIVAL_EPSILON = 0.015;
const AVATAR_ROTATION_SPEED = 7;
const WALK_CYCLE_SPEED = 8.5;
const WALK_ARM_SWING = 0.78;
const WALK_LEG_SWING = 0.62;
const LIMB_RETURN_SPEED = 10;

function getAvatarStyle(avatarId?: string): AvatarStyle {
  switch (avatarId) {
    case "frog":
      return {
        body: "#166534",

        head: "#4ade80",

        accent: "#86efac",
      };

    case "cat":
      return {
        body: "#92400e",

        head: "#f59e0b",

        accent: "#fde68a",
      };

    case "ghost":
      return {
        body: "#64748b",

        head: "#e2e8f0",

        accent: "#f8fafc",
      };

    case "blob":
      return {
        body: "#6d28d9",

        head: "#a78bfa",

        accent: "#ddd6fe",
      };

    case "robot":
      return {
        body: "#475569",

        head: "#94a3b8",

        accent: "#67e8f9",
      };

    case "duck":
      return {
        body: "#ca8a04",

        head: "#fde047",

        accent: "#fb923c",
      };

    case "alien":
      return {
        body: "#3f6212",

        head: "#84cc16",

        accent: "#d9f99d",
      };

    case "bear":
      return {
        body: "#78350f",

        head: "#a16207",

        accent: "#d6d3d1",
      };

    default:
      return {
        body: "#404040",

        head: "#737373",

        accent: "#d4d4d4",
      };
  }
}

function Seat3d({
  seatId,

  position,

  rotation,

  occupied,

  canMove,

  onClick,
}: Seat3dProps) {
  const interactive = !occupied && canMove;

  return (
    <group
      position={position}
      rotation={rotation}
      onClick={(event) => {
        event.stopPropagation();

        if (!interactive) {
          return;
        }

        onClick?.(seatId);
      }}
      onPointerEnter={(event) => {
        if (!interactive) {
          return;
        }

        event.stopPropagation();

        document.body.style.cursor = "pointer";
      }}
      onPointerLeave={() => {
        document.body.style.cursor = "default";
      }}
    >
      {/* Seat base */}

      <RoundedBox
        args={[1.25, 0.25, 0.9]}
        radius={0.12}
        smoothness={4}
        position={[0, 0.35, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color={occupied ? "#3f3f46" : interactive ? "#262626" : "#202020"}
        />
      </RoundedBox>

      {/* Back rest */}

      <RoundedBox
        args={[1.25, 0.95, 0.18]}
        radius={0.1}
        smoothness={4}
        position={[0, 0.8, -0.38]}
        castShadow
      >
        <meshStandardMaterial color={occupied ? "#404040" : "#292929"} />
      </RoundedBox>

      {/* Left leg */}

      <mesh position={[-0.42, 0.12, 0]} castShadow>
        <boxGeometry args={[0.12, 0.35, 0.12]} />

        <meshStandardMaterial color="#171717" />
      </mesh>

      {/* Right leg */}

      <mesh position={[0.42, 0.12, 0]} castShadow>
        <boxGeometry args={[0.12, 0.35, 0.12]} />

        <meshStandardMaterial color="#171717" />
      </mesh>
    </group>
  );
}

function Avatar3d({
  participant,
  position,
  bodyRotationY = 0,
  isCurrentUser,
  selected,
  hasUnreadDm,
  bubble,
  onClick,
  onBubbleClick,
}: Avatar3dProps) {
  const groupRef = useRef<Group>(null);
  const bodyRef = useRef<Group>(null);
  const leftArmRef = useRef<Group>(null);
  const rightArmRef = useRef<Group>(null);
  const leftLegRef = useRef<Group>(null);
  const rightLegRef = useRef<Group>(null);

  const style = getAvatarStyle(participant.avatarId);

  const initialPositionRef = useRef<[number, number, number]>([
    position[0],
    position[1],
    position[2],
  ]);

  const targetPositionRef = useRef(new Vector3(...position));
  const targetBodyRotationRef = useRef(bodyRotationY);

  /*
   * The first render should appear at the authoritative seat immediately.
   * Later seat changes only update the target. The rendered avatar then moves
   * toward that target without changing server-authoritative room state.
   */
  useEffect(() => {
    targetPositionRef.current.set(position[0], position[1], position[2]);
  }, [position[0], position[1], position[2]]);

  useEffect(() => {
    targetBodyRotationRef.current = bodyRotationY;
  }, [bodyRotationY]);

  /*
   * Each avatar receives a deterministic phase so everyone does not bob in
   * perfect sync.
   */
  const phase =
    participant.userId
      .split("")
      .reduce((total, character) => total + character.charCodeAt(0), 0) % 10;

  useFrame(({ clock }, delta) => {
    const group = groupRef.current;
    const body = bodyRef.current;

    if (!group) {
      return;
    }

    const target = targetPositionRef.current;

    const dx = target.x - group.position.x;
    const dy = target.y - group.position.y;
    const dz = target.z - group.position.z;
    const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const moving = distance > AVATAR_ARRIVAL_EPSILON;

    if (!moving) {
      group.position.set(target.x, target.y, target.z);
    } else {
      const step = Math.min(distance, AVATAR_MOVE_SPEED * delta);
      const ratio = step / distance;

      group.position.x += dx * ratio;
      group.position.y += dy * ratio;
      group.position.z += dz * ratio;
    }

    /*
     * Keep the existing subtle idle motion on the avatar body rather than the
     * root movement group. While moving, the bob becomes slightly stronger so
     * the walk does not look like a rigid glide.
     */
    if (body) {
      const idleBob =
        Math.sin(clock.elapsedTime * 1.5 + phase) * 0.025;

      const walkingBob = moving
        ? Math.abs(Math.sin(clock.elapsedTime * WALK_CYCLE_SPEED)) * 0.055
        : 0;

      body.position.y = idleBob + walkingBob;

      /*
       * While walking, face the direction of travel. Once the destination is
       * reached, rotate back toward the seat's environment-defined orientation.
       */
      const desiredRotationY =
        moving && Math.abs(dx) + Math.abs(dz) > 0.0001
          ? Math.atan2(dx, dz)
          : targetBodyRotationRef.current;

      const currentY = body.rotation.y;

      let difference = desiredRotationY - currentY;

      while (difference > Math.PI) {
        difference -= Math.PI * 2;
      }

      while (difference < -Math.PI) {
        difference += Math.PI * 2;
      }

      const maxRotationStep = AVATAR_ROTATION_SPEED * delta;

      if (Math.abs(difference) <= maxRotationStep) {
        body.rotation.y = desiredRotationY;
      } else {
        body.rotation.y += Math.sign(difference) * maxRotationStep;
      }

      const targetLean = moving
        ? Math.sin(clock.elapsedTime * WALK_CYCLE_SPEED + phase) * 0.035
        : 0;

      body.rotation.z +=
        (targetLean - body.rotation.z) * Math.min(1, 8 * delta);
    }

    /*
     * Arms and legs swing in opposite pairs only while the avatar is actually
     * travelling between authoritative seats. When movement stops, every limb
     * eases back to its neutral pose.
     */
    const walkPhase = clock.elapsedTime * WALK_CYCLE_SPEED + phase;
    const armSwing = moving ? Math.sin(walkPhase) * WALK_ARM_SWING : 0;
    const legSwing = moving ? Math.sin(walkPhase) * WALK_LEG_SWING : 0;

    const returnAmount = Math.min(1, LIMB_RETURN_SPEED * delta);

    if (leftArmRef.current) {
      leftArmRef.current.rotation.x +=
        (armSwing - leftArmRef.current.rotation.x) * returnAmount;
    }

    if (rightArmRef.current) {
      rightArmRef.current.rotation.x +=
        (-armSwing - rightArmRef.current.rotation.x) * returnAmount;
    }

    if (leftLegRef.current) {
      leftLegRef.current.rotation.x +=
        (-legSwing - leftLegRef.current.rotation.x) * returnAmount;
    }

    if (rightLegRef.current) {
      rightLegRef.current.rotation.x +=
        (legSwing - rightLegRef.current.rotation.x) * returnAmount;
    }
  });

  return (
    <group
      ref={groupRef}
      position={initialPositionRef.current}
      onClick={(event) => {
        event.stopPropagation();
        onClick?.();
      }}
      onPointerEnter={(event) => {
        if (!onClick) {
          return;
        }

        event.stopPropagation();
        document.body.style.cursor = "pointer";
      }}
      onPointerLeave={() => {
        document.body.style.cursor = "default";
      }}
    >
      {selected && (
        <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.48, 0.62, 32]} />
          <meshBasicMaterial color="#f5f5f5" transparent opacity={0.85} />
        </mesh>
      )}

      {/* Shadow */}

      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.4, 24]} />

        <meshBasicMaterial color="#000000" transparent opacity={0.3} />
      </mesh>

      <group ref={bodyRef} rotation={[0, bodyRotationY, 0]}>
        {/* Torso */}

        <RoundedBox
          args={[0.62, 0.72, 0.42]}
          radius={0.16}
          smoothness={4}
          position={[0, 0.83, 0]}
          castShadow
        >
          <meshStandardMaterial color={style.body} />
        </RoundedBox>

        {/* Head */}

        <mesh position={[0, 1.5, 0]} castShadow>
          <sphereGeometry args={[0.36, 20, 20]} />

          <meshStandardMaterial color={style.head} />
        </mesh>

        {/* Left eye */}

        <mesh position={[-0.13, 1.55, 0.32]}>
          <sphereGeometry args={[0.055, 12, 12]} />

          <meshStandardMaterial color="#111111" />
        </mesh>

        {/* Right eye */}

        <mesh position={[0.13, 1.55, 0.32]}>
          <sphereGeometry args={[0.055, 12, 12]} />

          <meshStandardMaterial color="#111111" />
        </mesh>

        {/* Avatar accent */}

        <mesh position={[0, 1.38, 0.34]}>
          <sphereGeometry args={[0.055, 12, 12]} />

          <meshStandardMaterial color={style.accent} />
        </mesh>

        {/* Left arm — pivot from shoulder */}

        <group
          ref={leftArmRef}
          position={[-0.4, 1.08, 0]}
          rotation={[0, 0, -0.12]}
        >
          <RoundedBox
            args={[0.18, 0.55, 0.18]}
            radius={0.08}
            smoothness={4}
            position={[0, -0.24, 0]}
            castShadow
          >
            <meshStandardMaterial color={style.body} />
          </RoundedBox>
        </group>

        {/* Right arm — pivot from shoulder */}

        <group
          ref={rightArmRef}
          position={[0.4, 1.08, 0]}
          rotation={[0, 0, 0.12]}
        >
          <RoundedBox
            args={[0.18, 0.55, 0.18]}
            radius={0.08}
            smoothness={4}
            position={[0, -0.24, 0]}
            castShadow
          >
            <meshStandardMaterial color={style.body} />
          </RoundedBox>
        </group>

        {/* Left leg — pivot from hip */}

        <group ref={leftLegRef} position={[-0.18, 0.52, 0.17]}>
          <RoundedBox
            args={[0.22, 0.5, 0.24]}
            radius={0.08}
            smoothness={4}
            position={[0, -0.24, 0]}
            castShadow
          >
            <meshStandardMaterial color={style.body} />
          </RoundedBox>
        </group>

        {/* Right leg — pivot from hip */}

        <group ref={rightLegRef} position={[0.18, 0.52, 0.17]}>
          <RoundedBox
            args={[0.22, 0.5, 0.24]}
            radius={0.08}
            smoothness={4}
            position={[0, -0.24, 0]}
            castShadow
          >
            <meshStandardMaterial color={style.body} />
          </RoundedBox>
        </group>

        {/* Online indicator */}

        <mesh position={[0.38, 1.72, 0.15]}>
          <sphereGeometry args={[0.075, 12, 12]} />

          <meshStandardMaterial
            color="#4ade80"
            emissive="#16a34a"
            emissiveIntensity={0.7}
          />
        </mesh>

        {hasUnreadDm && !isCurrentUser && (
          <mesh position={[-0.38, 1.72, 0.15]}>
            <sphereGeometry args={[0.085, 12, 12]} />

            <meshStandardMaterial
              color="#ef4444"
              emissive="#dc2626"
              emissiveIntensity={0.85}
            />
          </mesh>
        )}

      </group>

      {/* 3D nameplate */}

      {bubble && (
        <group
          position={[0, 2.85, 0]}
          onClick={(event) => {
            event.stopPropagation();
            onBubbleClick?.();
          }}
          onPointerEnter={(event) => {
            if (!onBubbleClick) {
              return;
            }

            event.stopPropagation();
            document.body.style.cursor = "pointer";
          }}
          onPointerLeave={() => {
            document.body.style.cursor = "default";
          }}
        >
          <RoundedBox args={[2.35, 0.72, 0.08]} radius={0.12} smoothness={4}>
            <meshStandardMaterial
              color="#f5f5f5"
              emissive="#262626"
              emissiveIntensity={0.08}
            />
          </RoundedBox>

          <Text
            position={[0, 0, 0.06]}
            fontSize={0.145}
            color="#171717"
            anchorX="center"
            anchorY="middle"
            maxWidth={2}
            lineHeight={1.15}
            textAlign="center"
          >
            {bubble}
          </Text>

          <mesh position={[0, -0.42, 0]} rotation={[0, 0, Math.PI / 4]}>
            <boxGeometry args={[0.2, 0.2, 0.06]} />

            <meshStandardMaterial color="#f5f5f5" />
          </mesh>
        </group>
      )}

      {bubble && !selected && (
        <mesh position={[0, 0.055, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.5, 0.57, 32]} />

          <meshBasicMaterial color="#d4d4d4" transparent opacity={0.7} />
        </mesh>
      )}

      <group position={[0, 2.15, 0]}>
        <Text
          fontSize={0.22}
          color="#f5f5f5"
          anchorX="center"
          anchorY="middle"
          outlineWidth={0.012}
          outlineColor="#0a0a0a"
        >
          {participant.displayName}
        </Text>

        <Text
          position={[0, -0.28, 0]}
          fontSize={0.12}
          color={isCurrentUser ? "#d4d4d4" : "#737373"}
          anchorX="center"
          anchorY="middle"
          outlineWidth={0.008}
          outlineColor="#0a0a0a"
        >
          {isCurrentUser
            ? "YOU"
            : participant.identityType === "GUEST"
              ? "GUEST"
              : "REGISTERED"}
        </Text>
      </group>
    </group>
  );
}

interface Room3dOccupantsProps extends Room3dEnvironmentProps {
  seats: SeatPosition3D[];
}

export default function Room3dOccupants({
  seats,
  users,
  assignments,
  currentUserId,
  onSeatClick,
  onParticipantClick,
  selectedParticipantId,
  dmUnreadCounts,
  activeBubbles,
  onChatBubbleClick,
}: Room3dOccupantsProps) {
  const occupiedSeatIds = new Set(Object.values(assignments));

  return (
    <>
      {seats.map((seat) => (
        <Seat3d
          key={seat.id}
          seatId={seat.id}
          position={seat.position}
          rotation={seat.rotation}
          occupied={occupiedSeatIds.has(seat.id)}
          canMove={Boolean(currentUserId)}
          onClick={onSeatClick}
        />
      ))}

      {users.map((participant) => {
        const seatId = assignments[participant.userId];

        if (!seatId) {
          return null;
        }

        const seat = seats.find((candidate) => candidate.id === seatId);

        if (!seat) {
          return null;
        }

        const avatarPosition: [number, number, number] = [
          seat.position[0],
          seat.position[1] + 0.3,
          seat.position[2],
        ];

        return (
          <Avatar3d
            key={participant.userId}
            participant={participant}
            position={avatarPosition}
            bodyRotationY={seat.rotation[1]}
            isCurrentUser={participant.userId === currentUserId}
            selected={selectedParticipantId === participant.userId}
            hasUnreadDm={(dmUnreadCounts[participant.userId] ?? 0) > 0}
            bubble={activeBubbles[participant.userId]?.content}
            onClick={
              onParticipantClick
                ? () => onParticipantClick(participant.userId)
                : undefined
            }
            onBubbleClick={onChatBubbleClick}
          />
        );
      })}
    </>
  );
}
