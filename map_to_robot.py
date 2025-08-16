import json
import argparse
import numpy as np

def get_3d_point(landmark_data, index):
    """Extracts (x, y, z) coordinates from landmark data."""
    point = landmark_data[index]
    return [point['x'], point['y'], point['z']]

def calculate_angle_3d(p1, p2, p3):
    """Calculates the angle between three 3D points (p1-p2-p3)."""
    v1 = np.array(p1) - np.array(p2)
    v2 = np.array(p3) - np.array(p2)

    # Normalize vectors
    v1_u = v1 / np.linalg.norm(v1)
    v2_u = v2 / np.linalg.norm(v2)

    # Calculate dot product and clamp to avoid arccos domain errors
    dot_product = np.dot(v1_u, v2_u)
    angle = np.arccos(np.clip(dot_product, -1.0, 1.0))

    return np.degrees(angle)

def define_robot_kinematics():
    """
    Defines the mapping from MediaPipe landmarks to robot joints.
    This is a placeholder and will need to be adjusted for the specific G1 29 DOF robot.
    The key is the name of the robot joint, and the value is a tuple:
    (type, [landmark_indices])
    'angle' type uses 3 landmarks to calculate an angle.
    More complex mappings would require different types.
    """
    # MediaPipe landmark names for reference:
    # 11: left_shoulder, 12: right_shoulder
    # 13: left_elbow,    14: right_elbow
    # 15: left_wrist,    16: right_wrist
    # 23: left_hip,      24: right_hip
    # 25: left_knee,     26: right_knee
    # 27: left_ankle,    28: right_ankle

    kinematics = {
        "right_elbow_bend": ("angle", [12, 14, 16]), # RShoulder, RElbow, RWrist
        "left_elbow_bend": ("angle", [11, 13, 15]),  # LShoulder, LElbow, LWrist
        "right_knee_bend": ("angle", [24, 26, 28]),   # RHip, RKnee, RAnkle
        "left_knee_bend": ("angle", [23, 25, 27]),    # LHip, LKnee, LAnkle
        "right_shoulder_pitch": ("angle", [24, 12, 14]), # RHip, RShoulder, RElbow
        "left_shoulder_pitch": ("angle", [23, 11, 13]),  # LHip, LShoulder, LElbow
        # ... more joint mappings would be added here to reach 29 DOFs
    }
    return kinematics

def main():
    parser = argparse.ArgumentParser(description="Map MediaPipe pose data to a G1 29 DOF robot.")
    parser.add_argument("input_file", type=str, help="Path to the pose_data.json file.")
    parser.add_argument("-o", "--output", type=str, default="robot_animation.json", help="Path to the output robot animation file.")
    args = parser.parse_args()

    print(f"Loading pose data from: {args.input_file}")
    try:
        with open(args.input_file, 'r') as f:
            pose_data = json.load(f)
    except FileNotFoundError:
        print(f"Error: Input file not found at {args.input_file}")
        return
    except json.JSONDecodeError:
        print(f"Error: Could not decode JSON from {args.input_file}")
        return

    print(f"Found {pose_data.get('frameCount', 0)} frames of data.")

    kinematics = define_robot_kinematics()
    robot_animation_frames = []

    for frame in pose_data.get('poses', []):
        timestamp = frame['timestamp']

        # This script processes the first detected person in each frame.
        if not frame['landmarks']:
            continue

        person_landmarks = frame['landmarks'][0]

        # Ensure we have enough landmarks to work with
        if len(person_landmarks) < 33:
            continue

        robot_pose = {"timestamp": timestamp, "joints": {}}

        for joint_name, (calc_type, landmark_indices) in kinematics.items():
            if calc_type == "angle":
                try:
                    p1 = get_3d_point(person_landmarks, landmark_indices[0])
                    p2 = get_3d_point(person_landmarks, landmark_indices[1])
                    p3 = get_3d_point(person_landmarks, landmark_indices[2])

                    angle = calculate_angle_3d(p1, p2, p3)
                    robot_pose["joints"][joint_name] = angle
                except (IndexError, ValueError) as e:
                    print(f"Warning: Could not calculate {joint_name} at timestamp {timestamp}. Reason: {e}")
            # Other calculation types could be handled here

        robot_animation_frames.append(robot_pose)

    output_data = {
        "source_file": args.input_file,
        "robot_model": "G1_29DOF_generic",
        "frame_count": len(robot_animation_frames),
        "animation": robot_animation_frames
    }

    print(f"Saving robot animation data to: {args.output}")
    with open(args.output, 'w') as f:
        json.dump(output_data, f, indent=2)

    print("Processing complete.")

if __name__ == "__main__":
    main()
